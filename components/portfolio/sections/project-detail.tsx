"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  ViewTransition,
} from "react";
import { flushSync } from "react-dom";

import { useRouter } from "next/navigation";

import { ArrowLeft, ExternalLink, Images, TextInitial } from "lucide-react";

import { motion, type AnimationDefinition, type Variants } from "framer-motion";

import type { CSSProperties } from "react";

import PortfolioButton from "@/components/ui/PortfolioButton";

import ProjectGallery, {
  type ProjectGalleryHandle,
} from "@/components/portfolio/sections/project-gallery";

import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";

import ThemeCta from "@/components/ui/theme-cta";
import SoundToggle from "@/components/ui/sound-toggle";

import { useProjectSelection } from "@/components/portfolio/project-selection";
import { COMPOSITION_QUERY } from "@/lib/responsive";
import {
  getProjectStateKeys,
  markForwardHandoff,
  markPausedRestore,
} from "@/lib/video-playback";
import { isConstrainedNetwork } from "@/lib/network-capability";

import {
  clearTransitionContext,
  orchestrateExitToHome,
  peekTransitionContext,
} from "@/components/portfolio/nav-intent";

import type { Project } from "@/types/project";

type ProjectDetailProps = {
  project: Project;
};

/* ============================================================================
   Expansion Timing — Disinkronkan dengan morph duration
   - morph-open: 450ms (slow → fast)
   - morph-close: 450ms (fast → slow)

   Timeline panel (terpisah dari card morph):
   - Back button entrance: 900ms
   - Info items: delay 500ms, durasi 350ms per item
   - Extra cards: mulai 85% (≈383ms) dari morph
   ============================================================================ */

const MORPH_DURATION_MS = 450; // sync dengan globals.css --project-card-open-duration
const EXTRA_CARDS_ENTRY_START = 0.85; // 85% ≈ 383ms

const BACK_BUTTON_ENTER_DURATION = 0.9; // 900ms (panel-open)
const BACK_BUTTON_EXIT_DURATION = 0.5; // 500ms (tetap cepat)

const BACK_BUTTON_EASE = [0.16, 1, 0.3, 1] as const;

const GALLERY_COMMIT_FALLBACK_MS = 500;
const VIEW_TRANSITION_FALLBACK_MS = 1000; // 450ms morph + buffer
const TEXT_EXIT_FALLBACK_MS = 1500;
const BACK_BUTTON_EXIT_FALLBACK_MS = 1500;
const SCROLL_FALLBACK_MS = 2000; // buffer auto-scroll (tween 500ms)

const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
  "Spacebar",
]);

const infoContainerVariants: Variants = {
  hidden: {},

  visible: {
    transition: {
      staggerChildren: 0.034,
      delayChildren: 0.5, // 500ms setelah panel mulai
    },
  },

  exit: {
    transition: {
      staggerChildren: 0.05,
      staggerDirection: -1,
      delayChildren: 0,
    },
  },
};

const infoItemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 18,
  },

  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35, // 350ms (lebih cepat agar selesai sebelum morph)
      ease: [0.25, 0.8, 0.25, 1],
    },
  },

  exit: {
    opacity: 0,
    y: 34,
    transition: {
      duration: 0.227, // tetap cepat untuk collapse
      ease: [0.4, 0, 0.6, 1],
    },
  },
};

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * Memberi batas waktu pada sebuah Promise.
 * Timer dibersihkan ketika Promise selesai lebih awal.
 */
function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T | undefined> {
  let timeoutId: number | undefined;

  const timeoutPromise = new Promise<undefined>((resolve) => {
    timeoutId = window.setTimeout(() => {
      resolve(undefined);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  });
}

export default function ProjectDetail({ project }: ProjectDetailProps) {
  const router = useRouter();
  const { setActiveSlug } = useProjectSelection();

  const [view, setView] = useState<"gallery" | "detail">("gallery");
  const [exiting, setExiting] = useState(false);

  const [, startTransition] = useTransition();

  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLDivElement>(null);

  const projectGalleryRef = useRef<ProjectGalleryHandle>(null);

  // Intent awal route ini: true saat masuk lewat morph project-open.
  // Dibaca sekali saat render sebelum effect clearTransitionContext berjalan.
  const [morphOpen] = useState(
    () => peekTransitionContext()?.intent === "project-open",
  );

  const exitingRef = useRef(false);
  const backSequencePendingRef = useRef(false);
  const mountedRef = useRef(true);

  // Mengontrol input selama seluruh proses Back.
  const backInputUnlockRef = useRef<(() => void) | null>(null);

  const exitTextResolveRef = useRef<(() => void) | null>(null);
  const completedExitInfoItemsRef = useRef(new Set<string>());

  const galleryCommitResolveRef = useRef<(() => void) | null>(null);
  const galleryCommitPendingRef = useRef(false);

  // True selama morph project-open belum selesai. Dipakai untuk menahan
  // toggle Gallery ⇄ Detail dan Back, karena flushSync dari keduanya bisa
  // membatalkan View Transition yang masih preparing (morph jadi ke-skip).
  const morphPendingRef = useRef(morphOpen);

  useEffect(() => {
    setActiveSlug(project.slug);
  }, [project.slug, setActiveSlug]);

  useEffect(() => {
    clearTransitionContext();
  }, []);

  useEffect(() => {
    if (isConstrainedNetwork()) return;

    router.prefetch("/");
  }, [router]);

  useEffect(() => {
    if (!morphOpen) return;

    let cancelled = false;

    void waitForProjectCoverMorph().then(() => {
      if (cancelled) return;

      morphPendingRef.current = false;
    });

    return () => {
      cancelled = true;
    };
  }, [morphOpen]);

  const prefetchHome = useCallback(() => {
    if (isConstrainedNetwork()) return;

    router.prefetch("/");
  }, [router]);

  /**
   * Cleanup ketika component meninggalkan halaman.
   */
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      galleryCommitPendingRef.current = false;

      galleryCommitResolveRef.current?.();
      galleryCommitResolveRef.current = null;

      projectGalleryRef.current?.cancelScroll();

      exitTextResolveRef.current?.();
      exitTextResolveRef.current = null;

      backInputUnlockRef.current?.();
      backInputUnlockRef.current = null;
    };
  }, []);

  const hasLinks = (project.links?.length ?? 0) > 0;

  /* -----------------------------------------------------------------------
     Lock scroll input
  ----------------------------------------------------------------------- */

  const lockBackInput = useCallback(() => {
    if (backInputUnlockRef.current) {
      return;
    }

    const scroller = scrollRef.current;
    const root = document.documentElement;

    const previousOverflowY = scroller?.style.overflowY ?? "";
    const previousScrollerBehavior = scroller?.style.scrollBehavior ?? "";
    const previousRootBehavior = root.style.scrollBehavior;

    if (scroller) {
      // ScrollTop tetap dapat diubah secara programatis oleh GSAP.
      scroller.style.overflowY = "hidden";
      scroller.style.scrollBehavior = "auto";
    }

    root.style.scrollBehavior = "auto";

    const preventScroll = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    const preventScrollKeys = (event: KeyboardEvent) => {
      if (!SCROLL_KEYS.has(event.key)) {
        return;
      }

      const target = event.target;

      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.matches("input, textarea, select, [contenteditable='true']"))
      ) {
        return;
      }

      event.preventDefault();
    };

    window.addEventListener("wheel", preventScroll, {
      capture: true,
      passive: false,
    });

    window.addEventListener("touchmove", preventScroll, {
      capture: true,
      passive: false,
    });

    window.addEventListener("keydown", preventScrollKeys, true);

    let released = false;

    const unlock = () => {
      if (released) {
        return;
      }

      released = true;

      window.removeEventListener("wheel", preventScroll, true);
      window.removeEventListener("touchmove", preventScroll, true);
      window.removeEventListener("keydown", preventScrollKeys, true);

      if (scroller) {
        scroller.style.overflowY = previousOverflowY;
        scroller.style.scrollBehavior = previousScrollerBehavior;
      }

      root.style.scrollBehavior = previousRootBehavior;

      if (backInputUnlockRef.current === unlock) {
        backInputUnlockRef.current = null;
      }
    };

    backInputUnlockRef.current = unlock;
  }, []);

  /* -----------------------------------------------------------------------
     Safe auto-scroll
  ----------------------------------------------------------------------- */

  const scrollToFirstCardSafely = useCallback(async (smooth: boolean) => {
    const gallery = projectGalleryRef.current;

    if (!gallery) {
      return;
    }

    const scrollPromise = gallery
      .scrollToFirstCard({ smooth })
      .then(() => true);

    const completed = await withTimeout(scrollPromise, SCROLL_FALLBACK_MS);

    if (completed === true) {
      return;
    }

    // Fallback jika tween scroll tidak selesai.
    gallery.cancelScroll();

    if (!mountedRef.current || exitingRef.current) {
      return;
    }

    await gallery.scrollToFirstCard({ smooth: false });
  }, []);

  /* -----------------------------------------------------------------------
     Wait for Gallery DOM/layout commit
  ----------------------------------------------------------------------- */

  useLayoutEffect(() => {
    if (view !== "gallery" || !galleryCommitPendingRef.current) {
      return;
    }

    galleryCommitPendingRef.current = false;
    galleryCommitResolveRef.current?.();
    galleryCommitResolveRef.current = null;
  }, [view]);

  const switchToGalleryAndWait = useCallback(async () => {
    const galleryCommitPromise = new Promise<void>((resolve) => {
      galleryCommitPendingRef.current = true;
      galleryCommitResolveRef.current = resolve;
    });

    // Commit sinkron agar Gallery siap sebelum extra-card exit dimulai.
    flushSync(() => {
      setView("gallery");
    });

    const committed = await withTimeout(
      galleryCommitPromise.then(() => true),
      GALLERY_COMMIT_FALLBACK_MS,
    );

    if (committed !== true) {
      await nextFrame();
    }
  }, []);

  /* -----------------------------------------------------------------------
     Track completion animasi exit informasi.
  ----------------------------------------------------------------------- */

  const handleInfoItemAnimationComplete = useCallback(
    (itemId: string, definition: AnimationDefinition) => {
      if (definition !== "exit" || !exitingRef.current) {
        return;
      }

      const completedItems = completedExitInfoItemsRef.current;

      completedItems.add(itemId);

      if (completedItems.size >= 4) {
        exitTextResolveRef.current?.();
        exitTextResolveRef.current = null;
      }
    },
    [],
  );

  /* -----------------------------------------------------------------------
     Memulai exit transition menuju Home.

     Animasi tombol menggunakan CSS translate property,
     agar tidak bentrok dengan transform milik Framer Motion.
  ----------------------------------------------------------------------- */

  const startBackExit = useCallback(async () => {
    if (exitingRef.current) {
      return;
    }

    exitingRef.current = true;
    setExiting(true);

    // Tidak boleh ada tween scroll yang tertinggal.
    projectGalleryRef.current?.cancelScroll();

    // Video detail berhenti sebelum panel exit dan morph collapse.
    // Tandai sesi back supaya video di Home dipulihkan dalam keadaan pause,
    // bukan autoplay dari detik 0 setelah card di-mount ulang.
    // Kalau sedang berada di view Detail (video gallery tidak ter-mount),
    // pakai state terakhir yang masih tersimpan untuk project ini.
    const capturedKeys = projectGalleryRef.current?.pauseVideos() ?? [];
    const restoreKeys =
      capturedKeys.length > 0
        ? capturedKeys
        : getProjectStateKeys(project.slug);

    markPausedRestore(restoreKeys);

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // Biarkan orchestrator mengatur intent dan navigasi,
    // termasuk ketika prefers-reduced-motion aktif.
    if (reduceMotion) {
      void orchestrateExitToHome(
        () =>
          router.push("/", {
            transitionTypes: ["project-close"],
          }),
        [],
        [],
        "project",
      );

      return;
    }

    completedExitInfoItemsRef.current.clear();

    const textExitPromise = new Promise<void>((resolve) => {
      exitTextResolveRef.current = resolve;
    });

    const boundedTextExit = withTimeout(
      textExitPromise,
      TEXT_EXIT_FALLBACK_MS,
    ).then(() => undefined);

    /**
     * Animasi tombol Back.
     * Gunakan translate, bukan transform, karena elemen ini
     * juga dikontrol oleh Framer Motion.
     */
    let boundedButtonExit: Promise<void> = Promise.resolve();

    const backNode = backButtonRef.current;

    if (backNode) {
      try {
        const animation = backNode.animate(
          [
            {
              opacity: 1,
              translate: "0px 0px",
            },
            {
              opacity: 1,
              translate: "80px 0px",
            },
          ],
          {
            duration: BACK_BUTTON_EXIT_DURATION * 1000,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            fill: "forwards",
          },
        );

        boundedButtonExit = withTimeout(
          animation.finished.then(
            () => undefined,
            () => undefined,
          ),
          BACK_BUTTON_EXIT_FALLBACK_MS,
        ).then(() => undefined);
      } catch (error) {
        console.error("Back button exit animation failed:", error);
      }
    }

    /**
     * Tunggu panel exit (teks + tombol) SELESAI dulu,
     * BARU trigger View Transition (card morph).
     * Ini mencegah View Transition menangkap panel sebagai static image
     * sebelum animasi exit kelihatan.
     */
    await Promise.all([boundedTextExit, boundedButtonExit]);

    /**
     * Navigator menunggu kedua animasi:
     * - Exit teks informasi.
     * - Exit tombol Back.
     *
     * Jadi halaman tidak berpindah saat tombol masih bergerak.
     */
    void orchestrateExitToHome(
      () =>
        router.push("/", {
          transitionTypes: ["project-close"],
        }),
      [],
      [],
      "project",
    );
  }, [project.slug, router]);

  /**
   * Menunggu animasi React View Transition yang masih aktif.
   */
  const waitForViewTransition = useCallback(async () => {
    await nextFrame();
    await nextFrame();

    const transitionAnimations = document
      .getAnimations()
      .filter((animation) => {
        const effect = animation.effect;

        if (!(effect instanceof KeyframeEffect)) {
          return false;
        }

        const pseudoElement = effect.pseudoElement;

        return (
          typeof pseudoElement === "string" &&
          pseudoElement.startsWith("::view-transition") &&
          animation.playState !== "finished" &&
          animation.playState !== "idle"
        );
      });

    if (transitionAnimations.length > 0) {
      await withTimeout(
        Promise.all(
          transitionAnimations.map((animation) =>
            animation.finished.then(
              () => undefined,
              () => undefined,
            ),
          ),
        ),
        VIEW_TRANSITION_FALLBACK_MS,
      );
    }

    await nextFrame();
  }, []);

  /* -----------------------------------------------------------------------
     Trigger extra cards entrance setelah morph selesai
   ----------------------------------------------------------------------- */
  useEffect(() => {
    if (view !== "gallery" || !projectGalleryRef.current) {
      return;
    }

    const enterExtraCards = async () => {
      // Mulai di X% morph duration (contoh: 85% ≈ 383ms)
      await new Promise((r) =>
        setTimeout(r, MORPH_DURATION_MS * EXTRA_CARDS_ENTRY_START),
      );

      // Animate extra cards masuk
      if (projectGalleryRef.current && !exitingRef.current) {
        await projectGalleryRef.current.animateExtraCardsIn();
      }
    };

    enterExtraCards();
  }, [view, project.slug]);

  /* -----------------------------------------------------------------------
     Back sequence

     Gallery view:
     1. Extra cards exit ke bawah.
     2. Auto-scroll ke first gallery card berjalan bersamaan.
     3. Setelah keduanya selesai, card morph + panel exit mulai bersama.

     Detail view:
     1. Auto-scroll ke first detail card.
     2. Switch ke Gallery.
     3. Extra cards exit sambil first gallery card disejajarkan.
     4. Card morph + panel exit mulai bersama.
  ----------------------------------------------------------------------- */

  const handleBack = useCallback(async () => {
    if (exitingRef.current || backSequencePendingRef.current) {
      return;
    }

    backSequencePendingRef.current = true;
    lockBackInput();

    try {
      // Morph project-open masih berjalan? Tunggu selesai dulu. Kalau tidak,
      // flushSync saat switch view bisa membatalkan View Transition yang
      // sedang preparing dan morph-nya jadi ke-skip.
      if (morphPendingRef.current) {
        await waitForProjectCoverMorph();
        morphPendingRef.current = false;
      }

      if (exitingRef.current || !mountedRef.current) {
        return;
      }

      if (view === "detail") {
        // Pertama, sejajarkan konten Detail agar handoff ke Gallery akurat.
        await scrollToFirstCardSafely(true);

        if (exitingRef.current || !mountedRef.current) {
          return;
        }

        // Gallery akan di-mount ulang. Buka sesi forward dengan posisi terakhir
        // yang disimpan saat pindah ke Detail, supaya cover tidak tampil dari
        // frame 0 dan capture di startBackExit membaca waktu yang benar.
        markForwardHandoff(getProjectStateKeys(project.slug));

        // Pastikan Gallery ter-render sebelum meminta extra cards keluar.
        await switchToGalleryAndWait();

        // Cover gallery adalah pasangan View Transition untuk morph collapse.
        // Kalau belum ada di DOM, tunggu beberapa frame agar collapse tidak
        // berjalan tanpa pasangan.
        for (let attempt = 0; attempt < 3; attempt += 1) {
          if (document.querySelector("[data-project-cover]")) {
            break;
          }

          await nextFrame();
        }
      }

      if (exitingRef.current || !mountedRef.current) {
        return;
      }

      const gallery = projectGalleryRef.current;

      // Extra cards turun dan menghilang bersamaan dengan auto-scroll.
      const extrasExitPromise = gallery
        ? gallery.animateExtraCardsOut()
        : Promise.resolve();

      const scrollPromise = scrollToFirstCardSafely(true);

      await Promise.all([extrasExitPromise, scrollPromise]);

      if (exitingRef.current || !mountedRef.current) {
        return;
      }

      backSequencePendingRef.current = false;
      startBackExit();
    } catch (error) {
      console.error("Back sequence failed:", error);

      projectGalleryRef.current?.cancelScroll();

      if (mountedRef.current && !exitingRef.current) {
        backSequencePendingRef.current = false;
        backInputUnlockRef.current?.();
        backInputUnlockRef.current = null;
      }
    } finally {
      if (!exitingRef.current) {
        backSequencePendingRef.current = false;
      }
    }
  }, [
    view,
    lockBackInput,
    scrollToFirstCardSafely,
    switchToGalleryAndWait,
    startBackExit,
    project.slug,
  ]);

  /* -----------------------------------------------------------------------
     Toggle Gallery / Detail
  ----------------------------------------------------------------------- */

  const handleToggleView = useCallback(() => {
    if (exitingRef.current || backSequencePendingRef.current) {
      return;
    }

    // Tahan toggle selama morph project-open belum selesai: setState ini
    // di-flush sinkron dan bisa men-skip View Transition yang masih preparing.
    if (morphPendingRef.current) {
      return;
    }

    projectGalleryRef.current?.cancelScroll();

    // Gallery akan di-unmount saat masuk ke view Detail. Simpan frame terakhir
    // supaya back ke Home tetap punya posisi segar walau user lama di_detail.
    // Saat kembali ke Gallery, buka sesi forward dengan posisi itu agar video
    // tidak restart dari 0.
    if (view === "gallery") {
      projectGalleryRef.current?.pauseVideos();
    } else {
      markForwardHandoff(getProjectStateKeys(project.slug));
    }

    startTransition(() => {
      setView((current) => (current === "gallery" ? "detail" : "gallery"));
    });
  }, [project.slug, startTransition, view]);

  /* -----------------------------------------------------------------------
     Live Preview
  ----------------------------------------------------------------------- */

  const handleLivePreview = useCallback(() => {
    if (exitingRef.current || backSequencePendingRef.current) {
      return;
    }

    const link = project.links?.find((l) => l.href && l.href !== "#");

    if (!link?.href) {
      return;
    }

    window.open(link.href, "_blank", "noopener,noreferrer");
  }, [project]);

  /* -----------------------------------------------------------------------
     Keyboard / outside click
  ----------------------------------------------------------------------- */

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        void handleBack();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;

      if (!target) {
        return;
      }

      if (stageRef.current?.contains(target)) {
        return;
      }

      if (target.closest("[data-detail-chrome]")) {
        return;
      }

      void handleBack();
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [handleBack]);

  /* -----------------------------------------------------------------------
     Desktop scrolling
  ----------------------------------------------------------------------- */

  useEffect(() => {
    const isDesktop = () => window.matchMedia(COMPOSITION_QUERY).matches;

    const canScroll = (element: HTMLElement) =>
      element.scrollHeight > element.clientHeight;

    const handleWheel = (event: WheelEvent) => {
      const scroller = scrollRef.current;

      if (backSequencePendingRef.current || exitingRef.current) {
        return;
      }

      if (!scroller || event.ctrlKey) {
        return;
      }

      if (!isDesktop() || !canScroll(scroller)) {
        return;
      }

      if (scroller.contains(event.target as Node)) {
        return;
      }

      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }

      event.preventDefault();

      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? scroller.clientHeight
            : 1;

      scroller.scrollTop += event.deltaY * unit;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const scroller = scrollRef.current;

      if (backSequencePendingRef.current || exitingRef.current) {
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (!scroller || !isDesktop() || !canScroll(scroller)) {
        return;
      }

      if (scroller.contains(event.target as Node)) {
        return;
      }

      const active = document.activeElement as HTMLElement | null;

      if (
        active &&
        (active.tagName === "BUTTON" ||
          active.tagName === "A" ||
          active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable)
      ) {
        return;
      }

      const page = scroller.clientHeight * 0.875;

      let delta: number;

      switch (event.key) {
        case "ArrowDown":
          delta = 40;
          break;

        case "ArrowUp":
          delta = -40;
          break;

        case "PageDown":
          delta = page;
          break;

        case "PageUp":
          delta = -page;
          break;

        case "Home":
          delta = -scroller.scrollTop;
          break;

        case "End":
          delta =
            scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
          break;

        case " ":
        case "Spacebar":
          delta = event.shiftKey ? -page : page;
          break;

        default:
          return;
      }

      event.preventDefault();
      scroller.scrollTop += delta;
    };

    document.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("wheel", handleWheel);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const toggleIcon = view === "gallery" ? TextInitial : Images;
  const toggleLabel = view === "gallery" ? "Detail" : "Gallery";

  // Nama View Transition selalu tersedia: new snapshot dipakai saat expanded,
  // old snapshot dipakai saat collapsed. Keduanya memakai satu timeline CSS.
  const infoCategoryStyle: CSSProperties = {
    viewTransitionName: "project-info-category",
  };

  const infoTitleStyle: CSSProperties = {
    viewTransitionName: "project-info-title",
  };

  const infoRoleStyle: CSSProperties = {
    viewTransitionName: "project-info-role",
  };

  const infoActionsStyle: CSSProperties = {
    viewTransitionName: "project-info-actions",
  };

  const backButtonStyle: CSSProperties = {
    viewTransitionName: "project-back-button",
  };

  const mobileDockStyle: CSSProperties = {
    viewTransitionName: "project-mobile-dock",
  };

  return (
    <main
      id="top"
      className="bg-surface text-foreground compose:h-[100svh] compose:overflow-hidden relative min-h-[100svh] w-full overflow-x-clip pr-[var(--page-gutter-right)] pl-[var(--page-gutter)]"
    >
      <div
        data-detail-chrome
        className="fixed top-5 right-5 z-50 flex items-center gap-2"
      >
        <SoundToggle />
        <ThemeCta />
      </div>

      <div
        ref={stageRef}
        className="compose:h-full compose:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] compose:grid-rows-1 compose:gap-[var(--grid-gap)] relative mr-0 ml-auto grid w-full max-w-[1600px] grid-cols-1 items-stretch gap-0"
      >
        {/* Left: project information */}
        <section className="compose:justify-center compose:py-24 relative z-0 flex w-full flex-col items-start pt-16 pb-12">
          {/* Desktop Back button */}
          <div className="compose:block compose:translate-x-[calc(100%+1rem)] absolute top-1/2 right-0 hidden translate-x-[calc(100%+0.75rem)] -translate-y-1/2">
            <motion.div
              ref={backButtonRef}
              initial={{ x: 80 }}
              animate={{ x: 0 }}
              transition={{
                duration: BACK_BUTTON_ENTER_DURATION,
                ease: BACK_BUTTON_EASE,
              }}
              className="relative"
            >
              <PortfolioButton
                text={false}
                icon={ArrowLeft}
                aria-label="Kembali"
                onClick={handleBack}
                onPointerDown={prefetchHome}
                onFocus={prefetchHome}
                sound="collapsed"
              />
            </motion.div>
          </div>

          <ViewTransition name="project-info" share="auto" default="none">
            <div className="compose:text-left w-full text-center">
              <motion.div
                initial="hidden"
                animate={exiting ? "exit" : "visible"}
                variants={infoContainerVariants}
              >
                <motion.div
                  variants={infoItemVariants}
                  onAnimationComplete={(definition) =>
                    handleInfoItemAnimationComplete("category", definition)
                  }
                  className="text-muted compose:justify-start mb-4 flex items-center justify-center gap-2 text-[length:var(--text-fluid-meta)] tracking-[0.18em] uppercase"
                >
                  {project.category} — {project.year}
                </motion.div>

                <motion.h1
                  variants={infoItemVariants}
                  onAnimationComplete={(definition) =>
                    handleInfoItemAnimationComplete("title", definition)
                  }
                  className="font-regular text-[length:var(--text-fluid-heading-sm)] leading-[1.05]"
                >
                  {project.name}
                </motion.h1>

                <motion.p
                  variants={infoItemVariants}
                  onAnimationComplete={(definition) =>
                    handleInfoItemAnimationComplete("role", definition)
                  }
                  className="font-regular text-muted text-[length:var(--text-fluid-heading-lg)] leading-[1.1]"
                >
                  {project.role}
                </motion.p>

                {/* Desktop actions */}
                <motion.div
                  variants={infoItemVariants}
                  onAnimationComplete={(definition) =>
                    handleInfoItemAnimationComplete("actions", definition)
                  }
                  className="compose:flex mt-12 hidden items-center gap-2"
                >
                  <PortfolioButton
                    text
                    icon={toggleIcon}
                    iconPosition="left"
                    colour={view === "detail" ? "dark" : "light"}
                    onClick={handleToggleView}
                    sound="detailbutton"
                  >
                    {toggleLabel}
                  </PortfolioButton>

                  <PortfolioButton
                    text
                    icon={ExternalLink}
                    disabled={!hasLinks}
                    onClick={handleLivePreview}
                  >
                    Live Preview
                  </PortfolioButton>
                </motion.div>
              </motion.div>
            </div>
          </ViewTransition>
        </section>

        {/* Right: gallery */}
        <section className="compose:h-full compose:min-h-0 relative z-20 w-full">
          <motion.div
            ref={scrollRef}
            layoutScroll
            className="project-gallery-scroll compose:h-full compose:min-h-0 compose:overflow-y-auto compose:overscroll-contain compose:[scrollbar-width:none] compose:[&::-webkit-scrollbar]:hidden w-full"
          >
            <ProjectGallery
              ref={projectGalleryRef}
              project={project}
              view={view}
              morphOpen={morphOpen}
              onToggleView={handleToggleView}
            />
          </motion.div>
        </section>
      </div>

      {/* Mobile dock */}
      <motion.div
        data-detail-chrome
        className="compose:hidden fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2 px-4 py-3"
        initial={{ opacity: 0, y: 20 }}
        animate={exiting ? { opacity: 0, y: 34 } : { opacity: 1, y: 0 }}
        transition={{
          duration: exiting ? 0.24 : 0.48,
          ease: exiting ? [0.4, 0, 0.6, 1] : [0.25, 0.8, 0.25, 1],
        }}
      >
        <PortfolioButton
          text={false}
          icon={ArrowLeft}
          aria-label="Kembali"
          onClick={handleBack}
          onPointerDown={prefetchHome}
          onFocus={prefetchHome}
          sound="collapsed"
        />

        <PortfolioButton
          text
          icon={toggleIcon}
          iconPosition="left"
          colour={view === "detail" ? "dark" : "light"}
          onClick={handleToggleView}
          sound="detailbutton"
        >
          {toggleLabel}
        </PortfolioButton>

        <PortfolioButton
          text
          icon={ExternalLink}
          disabled={!hasLinks}
          onClick={handleLivePreview}
        >
          Live Preview
        </PortfolioButton>
      </motion.div>
    </main>
  );
}
