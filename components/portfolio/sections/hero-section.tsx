"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { flushSync } from "react-dom";

import { useRouter } from "next/navigation";
import type { Route } from "next";

import HeroIdentity from "@/components/portfolio/sections/hero-identity";
import FeaturedWork from "@/components/portfolio/sections/featured-work";
import ThemeCta from "@/components/ui/theme-cta";
import SoundToggle from "@/components/ui/sound-toggle";

import { IntroProvider } from "@/components/portfolio/intro";
import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";
import { useProjectSelection } from "@/components/portfolio/project-selection";

import { about } from "@/content/about";

import {
  beginProjectOpenTransition,
  subscribeNavAnimation,
  peekTransitionContext,
  type NavIntent,
} from "@/components/portfolio/nav-intent";

import type { Project } from "@/types/project";
import {
  captureVideoState,
  clearPausedRestore,
  markForwardHandoff,
  prunePausedRestore,
} from "@/lib/video-playback";
import { isConstrainedNetwork } from "@/lib/network-capability";

type HeroSectionProps = {
  projects: Project[];
};

export default function HeroSection({ projects }: HeroSectionProps) {
  const router = useRouter();

  const { activeSlug, setActiveSlug } = useProjectSelection();

  const initialIndex = Math.max(
    0,
    projects.findIndex((project) => project.slug === activeSlug),
  );

  const initialIntent = peekTransitionContext()?.intent ?? null;

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [closing, setClosing] = useState(false);
  const [aboutExiting, setAboutExiting] = useState(false);

  const [returnIntent, setReturnIntent] = useState<NavIntent | null>(
    initialIntent,
  );

  // Namespace identity untuk Home <-> About.
  // Saat kembali dari About, Hero langsung memakai namespace hero-about-*.
  const [aboutIdentityActive, setAboutIdentityActive] = useState(
    () => initialIntent === "home-cold",
  );

  // Nilai ini tidak di-reset setelah entry selesai.
  // Nilai baru hanya diberikan ketika kembali dari Project Detail.
  const [projectEntryKey, setProjectEntryKey] = useState(() =>
    initialIntent === "home-from-project" ? 1 : 0,
  );

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const aboutNavigatingRef = useRef(false);
  const navigationStartedRef = useRef(false);
  const returnClosingRef = useRef(false);
  const aboutWarmRef = useRef(false);

  const activeProject = projects[activeIndex];

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handleActiveIndexChange = useCallback(
    (index: number) => {
      if (closing) return;

      setActiveIndex(index);

      const next = projects[index];

      if (next) {
        setActiveSlug(next.slug);

        // Jaga card aktif tetap warm di client cache, termasuk saat berpindah
        // project lewat wheel/keyboard (tanpa hover).
        router.prefetch(`/project/${next.slug}` as Route);
      }
    },
    [closing, projects, router, setActiveSlug],
  );

  // Home -> Project.
  const handleOpen = useCallback(() => {
    if (
      !activeProject ||
      closing ||
      navigationStartedRef.current ||
      returnClosingRef.current
    ) {
      return;
    }

    navigationStartedRef.current = true;

    clearCloseTimer();

    // WAAPI About dibatalkan SEBELUM Next mengambil snapshot transisi.
    beginProjectOpenTransition();

    // Buka project baru = sesi restore back selesai. Video boleh autoplay lagi.
    clearPausedRestore();

    // Simpan frame Home SEBELUM elemen video di-unmount saat navigasi, lalu
    // tandai handoff supaya gallery seek ke posisi ini (bukan mulai dari 0).
    // Urutan ini penting: clearPausedRestore() mengosongkan states map.
    // Root dibatasi ke kartu aktif agar video project lain tidak ikut masuk
    // dalam daftar yang harus di-restore gallery.
    const activeCard = document.querySelector("[data-active]");
    const keys = captureVideoState(activeCard ?? document, activeProject.slug);
    markForwardHandoff(keys);

    // Kembalikan namespace ke Hero <-> Project sebelum navigasi.
    flushSync(() => {
      setAboutIdentityActive(false);
    });

    setReturnIntent(null);
    setClosing(true);

    router.push(`/project/${activeProject.slug}` as Route, {
      transitionTypes: ["project-open"],
    });
  }, [activeProject, closing, router, clearCloseTimer]);

  const handleCollapseComplete = useCallback(() => {
    // Navigation sudah dimulai ketika card diklik.
  }, []);

  // Project / About -> Home.
  useEffect(() => {
    let cancelled = false;

    const unsubscribe = subscribeNavAnimation((phase) => {
      if (phase !== "navigating") return;

      const intent = peekTransitionContext()?.intent;

      if (intent === "home-from-project") {
        clearCloseTimer();

        navigationStartedRef.current = false;

        setClosing(false);
        setReturnIntent(intent);

        // Blokir re-open selama window collapse morph (450ms + buffer)
        // agar klik tidak membatalkan morph yang sedang berjalan.
        returnClosingRef.current = true;
        window.setTimeout(() => {
          returnClosingRef.current = false;
        }, 550);

        // Entry hero ditunda sampai morph collapse selesai supaya tidak
        // membanjiri frame yang sama dengan snapshot + fan + video.
        void waitForProjectCoverMorph().then(() => {
          if (!cancelled) setProjectEntryKey((key) => key + 1);
        });
      }

      if (intent === "home-cold") {
        navigationStartedRef.current = false;
        aboutNavigatingRef.current = false;

        setClosing(false);
        setAboutExiting(false);
        setReturnIntent(intent);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [clearCloseTimer]);

  const handleOpenAbout = useCallback(() => {
    if (aboutNavigatingRef.current) return;

    // Project-open tidak boleh dialihkan ke About.
    if (peekTransitionContext()?.intent === "project-open") {
      return;
    }

    aboutNavigatingRef.current = true;

    // Aktifkan namespace Hero <-> About sebelum navigasi.
    // Ini juga berlaku ketika prefers-reduced-motion aktif.
    // (Dipindahkan ke handleAboutLeft — tepat sebelum push — supaya
    // flushSync tidak menyela animasi slide-out di tengah.)
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      flushSync(() => {
        setAboutIdentityActive(true);
      });

      router.push("/about" as Route, {
        transitionTypes: ["to-about"],
      });

      return;
    }

    setAboutExiting(true);
  }, [router]);

  const handleAboutLeft = useCallback(() => {
    // Aktifkan namespace Hero <-> About tepat sebelum push, bukan di tengah
    // animasi slide-out (menghindari re-render sync yang menyela slide).
    flushSync(() => {
      setAboutIdentityActive(true);
    });

    router.push("/about" as Route, {
      transitionTypes: ["to-about"],
    });
  }, [router]);

  const handlePrefetch = useCallback(() => {
    // Save-Data / 2G: jangan unduh RSC payload atau warm-up gambar.
    if (isConstrainedNetwork()) return;

    if (activeProject) {
      router.prefetch(`/project/${activeProject.slug}` as Route);
    }

    router.prefetch("/about" as Route);

    if (!aboutWarmRef.current) {
      aboutWarmRef.current = true;

      const image = new window.Image();
      image.decoding = "async";
      image.src = about.paperImage;
    }
  }, [activeProject, router]);

  useEffect(() => {
    if (activeProject) {
      setActiveSlug(activeProject.slug);
    }
  }, [activeProject, setActiveSlug]);

  useEffect(() => {
    if (isConstrainedNetwork()) return;

    router.prefetch("/about" as Route);
  }, [router]);

  // Prefetch semua project + About LANGSUNG saat mount. Versi lama menundanya
  // lewat requestIdleCallback(2500ms); kalau user klik card sebelum idle callback
  // jalan, Next commit fallback dulu → pasangan `project-cover-*` tidak terbentuk
  // dan morph tampak "crash". Klik kedua normal karena cache sudah panas.
  useEffect(() => {
    if (isConstrainedNetwork()) return;

    projects.forEach((project) => {
      router.prefetch(`/project/${project.slug}` as Route);
    });

    router.prefetch("/about" as Route);
  }, [projects, router]);

  // Layout effect parent berjalan setelah layout effect kartu, jadi semua
  // restore sudah dicoba. Sisa key yang videonya tidak ada di Home dibuang
  // supaya sesi back tidak menggantung.
  useLayoutEffect(() => {
    prunePausedRestore(document);
  }, []);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  return (
    <IntroProvider>
      <main
        id="top"
        className="bg-surface text-foreground compose:min-h-[200svh] relative min-h-[100svh] w-full overflow-x-clip"
      >
        <div className="compose:sticky compose:top-0 compose:h-[100svh] compose:min-h-0 relative flex min-h-[100svh] w-full items-center px-[var(--page-gutter)]">
          <div className="fixed top-5 right-5 z-50 flex items-center gap-1">
            <SoundToggle />
            <ThemeCta />
          </div>

          <div className="compose:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] relative mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-[var(--grid-gap)] py-[var(--section-pad-y)]">
            <section className="compose:items-start relative z-10 flex w-full flex-col items-center">
              <HeroIdentity
                onOpenAbout={handleOpenAbout}
                projectExiting={closing}
                projectEntryKey={projectEntryKey}
                returnIntent={returnIntent}
                transitionScope={aboutIdentityActive ? "about" : "project"}
              />
            </section>

            <section className="relative flex items-center justify-center">
              <FeaturedWork
                projects={projects}
                activeIndex={activeIndex}
                onActiveIndexChange={handleActiveIndexChange}
                closing={closing}
                onOpen={handleOpen}
                onCollapseComplete={handleCollapseComplete}
                onPrefetch={handlePrefetch}
                aboutExit={aboutExiting}
                onAboutExit={handleAboutLeft}
                showCarousel={true}
              />
            </section>
          </div>
        </div>
      </main>
    </IntroProvider>
  );
}
