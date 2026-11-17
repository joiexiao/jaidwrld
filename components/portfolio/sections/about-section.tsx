"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, type Variants } from "framer-motion";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import MenuButton from "@/components/ui/menu-button";
import { contactOptions } from "@/content/contact";
import ThemeCta from "@/components/ui/theme-cta";
import SoundToggle from "@/components/ui/sound-toggle";
import IdentityHeading from "@/components/portfolio/identity-heading";
import FlipCard from "@/components/animation/Flipcard";
import { useTheme } from "@/hooks/use-theme";
import { useCompositionMode } from "@/hooks/use-composition-mode";
import { useLowEndDevice } from "@/hooks/use-low-end-device";
import { isConstrainedNetwork } from "@/lib/network-capability";
import { playSound } from "@/lib/sound";

import { useProjectSelection } from "@/components/portfolio/project-selection";

import {
  clearTransitionContext,
  peekTransitionContext,
  peekCarouselBounds,
  clearCarouselBounds,
  setTransitionContext,
  BUTTON_EXIT_DURATION,
  GHOST_CARD_DURATION,
  subscribeNavAnimation,
  orchestrateExitToHome,
  type AnimationPhase,
} from "@/components/portfolio/nav-intent";

import {
  ProjectCard,
  GHOST_CARD_SHOW_META,
} from "@/components/portfolio/carousel";

import type { Project } from "@/types/project";
import type { About } from "@/content/about";

// Lanyard (Three.js) is desktop-composition only and must never run during
// SSR or on tablet portrait. Loading it lazily keeps the mobile bundle light.
const Lanyard = dynamic(() => import("@/components/animation/lanyard"), {
  ssr: false,
});

type AboutSectionProps = {
  projects: Project[];
  about: About;
};

// Durasi slide keluar menu About sebelum navigasi balik.
const MENU_OUT_MS = BUTTON_EXIT_DURATION;

// Card About → Home: masuk dari kanan menimpa kertas yang sudah memudar.
const cardEnterVariants: Variants = {
  hidden: { x: "110vw" },
  enter: {
    x: 0,
    transition: {
      duration: GHOST_CARD_DURATION / 1000,
      ease: [0.45, 0, 0.55, 1],
    },
  },
};

// Ghost card yang meluncur dari kanan sebelum navigasi balik ke Home.
function EnterCard({
  project,
  onReady,
  carouselCenterY,
}: {
  project: Project;
  onReady: () => void;
  carouselCenterY?: number;
}) {
  // Geser vertikal supaya center ghost card sama dengan center carousel Home.
  const offsetY =
    carouselCenterY === undefined || typeof window === "undefined"
      ? 0
      : carouselCenterY - window.innerHeight / 2;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex -translate-y-1/2 justify-center"
      style={{ marginTop: offsetY }}
    >
      <motion.div
        aria-hidden="true"
        initial="hidden"
        animate="enter"
        variants={cardEnterVariants}
        onAnimationComplete={(definition) => {
          if (definition === "enter") onReady();
        }}
      >
        <ProjectCard
          project={project}
          showMeta={GHOST_CARD_SHOW_META}
          cardWidth="min(270px, 82vw)"
        />
      </motion.div>
    </div>
  );
}

// Halaman About:
// - Viewport About tetap fixed.
// - Konten About scroll di dalam container.
// - Overscroll tidak diteruskan ke halaman di belakangnya.
// - Panel kanan Lanyard tetap sticky sepanjang scroll.
export default function AboutSection({ projects, about }: AboutSectionProps) {
  const router = useRouter();
  const { activeSlug } = useProjectSelection();
  const { resolvedTheme } = useTheme();

  // Container scroll internal About.
  const aboutScrollRef = useRef<HTMLDivElement>(null);

  // Card yang akan naik dari dock saat kembali ke Home.
  const ghostProject =
    projects.find((project) => project.slug === activeSlug) ?? projects[0];

  // Scroll ke atas sebelum navigasi.
  const scrollFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollCleanupRef = useRef<(() => void) | null>(null);
  const navigatingRef = useRef(false);
  const backScrollingRef = useRef(false);

  // Koreografi slide untuk menu About.
  const [coldEnter] = useState(
    () => peekTransitionContext()?.intent === "about-cold",
  );
  const [carouselBounds] = useState(() => peekCarouselBounds());

  const [menuPhase, setMenuPhase] = useState<"idle" | "exiting" | "dismissed">(
    "idle",
  );

  // Card ghost: leaving = kertas memudar + card meluncur dari kanan.
  const [leaving, setLeaving] = useState(false);

  // Card sudah sampai di posisi.
  const [cardLanded, setCardLanded] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(true);

  // Ghost hanya dirender di satu container (desktop/mobile).
  // Tablet portrait keeps the mobile composition, so Lanyard stays unmounted.
  const isDesktop = useCompositionMode();
  const lowEnd = useLowEndDevice();

  // FlipCard mobile entrance animation state.
  const [showFlipcardEnter, setShowFlipcardEnter] = useState(false);

  // Reveal text about setelah FlipCard entry selesai (mobile) / langsung (desktop).
  const [textAboutRevealed, setTextAboutRevealed] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);

  // Intent sekali pakai — bersihkan setelah dibaca.
  useEffect(() => {
    clearTransitionContext();
    clearCarouselBounds();
  }, []);

  // Kunci scroll body agar hanya container About yang bisa scroll.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousOverscrollBehavior = document.body.style.overscrollBehaviorY;

    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehaviorY = "none";

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehaviorY = previousOverscrollBehavior;
    };
  }, []);

  // Buka scroll internal setelah animasi masuk (cold-in-right 420ms) selesai.
  useEffect(() => {
    if (!coldEnter) {
      setIsTransitioning(false);
      return;
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      setIsTransitioning(false);
      return;
    }

    const timer = setTimeout(() => setIsTransitioning(false), 450);

    return () => clearTimeout(timer);
  }, [coldEnter]);

  useEffect(() => {
    if (isConstrainedNetwork()) return;

    router.prefetch("/");
  }, [router]);

  // FlipCard mobile entrance: trigger on mount for mobile only.
  useEffect(() => {
    if (isDesktop) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      setShowFlipcardEnter(true);
      return;
    }

    // Small delay to ensure render before animation starts.
    const timer = setTimeout(() => setShowFlipcardEnter(true), 0);
    return () => clearTimeout(timer);
  }, [isDesktop]);

  // Text about reveal: setelah FlipCard entry selesai (mobile ~760ms),
  // langsung di desktop (tanpa FlipCard).
  useEffect(() => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      setTextAboutRevealed(true);
      return;
    }

    const delay = isDesktop ? 0 : 760;
    const timer = setTimeout(() => setTextAboutRevealed(true), delay);
    return () => clearTimeout(timer);
  }, [isDesktop]);

  useEffect(() => {
    return () => {
      if (scrollFallbackRef.current) {
        clearTimeout(scrollFallbackRef.current);
      }

      scrollCleanupRef.current?.();
    };
  }, []);

  // ============================================================
  // FIX: Wheel scroll tetap bekerja saat cursor berada di Lanyard.
  // ============================================================
  useEffect(() => {
    const scrollContainer = aboutScrollRef.current;

    if (!scrollContainer) return;

    const handleWheel = (event: WheelEvent) => {
      // Jangan scroll selama animasi transisi.
      if (isTransitioning) {
        event.preventDefault();
        return;
      }

      // Jangan ganggu auto-scroll (back) yang sedang berjalan.
      if (backScrollingRef.current) {
        event.preventDefault();
        return;
      }

      // Abaikan horizontal scroll.
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }

      // Tidak ada konten yang bisa di-scroll.
      if (scrollContainer.scrollHeight <= scrollContainer.clientHeight) {
        return;
      }

      // Ambil alih wheel event dari elemen di dalam container,
      // termasuk canvas Lanyard.
      event.preventDefault();
      event.stopPropagation();

      scrollContainer.scrollTop += event.deltaY;
    };

    scrollContainer.addEventListener("wheel", handleWheel, {
      passive: false,
      capture: true,
    });

    return () => {
      scrollContainer.removeEventListener("wheel", handleWheel, {
        capture: true,
      });
    };
  }, [isTransitioning]);

  // Push ke Home setelah slide keluar menu selesai.
  const finishBack = useCallback(() => {
    if (navigatingRef.current) return;

    navigatingRef.current = true;

    if (scrollFallbackRef.current) {
      clearTimeout(scrollFallbackRef.current);
    }

    scrollCleanupRef.current?.();

    router.push("/", { transitionTypes: ["to-home"] });
  }, [router]);

  // Kertas memudar + card ghost meluncur dari kanan.
  const navigateBack = useCallback(() => {
    if (menuPhase !== "idle" || leaving) return;

    const node = menuRef.current;
    let exitAnim: Animation | undefined;

    if (node) {
      exitAnim = node.animate(
        [
          { opacity: 1, transform: "translateX(0px)" },
          { opacity: 0, transform: "translateX(56px)" },
        ],
        {
          duration: MENU_OUT_MS,
          easing: "cubic-bezier(0.45, 0, 0.55, 1)",
          fill: "forwards",
        },
      );
      exitAnim.finished.then(
        () => setMenuPhase("dismissed"),
        () => {},
      );
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      orchestrateExitToHome(finishBack, []);
      return;
    }

    setLeaving(true);

    if (!ghostProject) {
      setCardLanded(true);
      setMenuPhase("dismissed");
      return;
    }

    setMenuPhase("exiting");

    orchestrateExitToHome(() => {
      setMenuPhase("dismissed");
      setCardLanded(true);
    }, [
      {
        name: "about-menu-exit",
        run: () => exitAnim ?? null,
      },
    ]);
  }, [menuPhase, leaving, ghostProject, finishBack]);

  // Subscribe ke orchestrator untuk menjalankan WAAPI menu keluar (jika dipicu phase eksternal).
  useEffect(() => {
    const unsubscribe = subscribeNavAnimation((phase: AnimationPhase) => {
      if (phase === "button-exit" && menuPhase === "idle") {
        const node = menuRef.current;

        if (!node) return;

        const out = node.animate(
          [
            { opacity: 1, transform: "translateX(0px)" },
            { opacity: 0, transform: "translateX(56px)" },
          ],
          {
            duration: MENU_OUT_MS,
            easing: "cubic-bezier(0.45, 0, 0.55, 1)",
            fill: "forwards",
          },
        );

        out.finished.then(
          () => setMenuPhase("dismissed"),
          () => {},
        );
      }
    });

    return unsubscribe;
  }, [menuPhase]);

  // Navigasi setelah menu keluar dan card ghost sampai di posisinya.
  useEffect(() => {
    if (menuPhase === "dismissed" && cardLanded) {
      finishBack();
    }
  }, [menuPhase, cardLanded, finishBack]);

  // Back: scroll container About ke atas dulu jika user sedang berada di bawah.
  const handleBackHome = useCallback(() => {
    const scrollContainer = aboutScrollRef.current;

    if (!scrollContainer) {
      navigateBack();
      return;
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion || scrollContainer.scrollTop <= 4) {
      navigateBack();
      return;
    }

    // Guard: jangan mulai scroll kedua kalau masih berjalan.
    if (backScrollingRef.current) return;
    backScrollingRef.current = true;

    const clearScrollWait = () => {
      if (scrollFallbackRef.current) {
        clearTimeout(scrollFallbackRef.current);
        scrollFallbackRef.current = null;
      }

      scrollCleanupRef.current?.();
      scrollCleanupRef.current = null;
      backScrollingRef.current = false;
    };

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearScrollWait();
      scrollContainer.scrollTop = 0;
      // Tunggu 3 frame agar momentum benar-benar mati, lalu navigasi.
      // Jangan restore style sebelum navigateBack (hindari reflow bounce).
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            scrollContainer.scrollTop = 0;
            navigateBack();
          });
        });
      });
    };

    // Fallback safety kalau rAF loop tidak selesai.
    scrollFallbackRef.current = setTimeout(finish, 700);

    scrollContainer.style.overflowY = "hidden";
    scrollContainer.style.scrollBehavior = "auto";
    scrollContainer.style.setProperty("-webkit-overflow-scrolling", "auto");
    scrollContainer.style.overscrollBehaviorY = "none";
    scrollContainer.style.touchAction = "none";

    // Paksa reflow untuk membatalkan momentum scrolling yang sedang berjalan.
    void scrollContainer.offsetHeight;
    scrollContainer.scrollTop = scrollContainer.scrollTop;

    // Loop rAF deterministik: scrollTop → 0 dengan ease-out cubic, clamp ≥ 0.
    const start = scrollContainer.scrollTop;
    const duration = 400;
    const startTime = performance.now();

    const step = (now: number) => {
      if (done) return;

      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      const value = start * (1 - eased);

      scrollContainer.scrollTop = Math.max(0, value);

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        scrollContainer.scrollTop = 0;
        finish();
      }
    };

    requestAnimationFrame(step);
  }, [navigateBack]);

  return (
    <main
      id="top"
      className="bg-surface text-foreground fixed inset-0 h-dvh w-full overflow-hidden"
    >
      <div className="fixed top-5 right-5 z-50 flex items-center gap-1">
        <SoundToggle />
        <ThemeCta />
      </div>

      {/* Internal About scroll viewport */}
      <div
        ref={aboutScrollRef}
        className={[
          "absolute inset-0",
          "overflow-x-clip overflow-y-auto",
          "overscroll-y-contain",
          "touch-pan-y",
          "scrollbar-none",
          "px-[var(--page-gutter)]",
          isTransitioning ? "overflow-y-hidden" : "",
        ].join(" ")}
        style={{
          WebkitOverflowScrolling: "touch",
          overscrollBehaviorY: "contain",
        }}
      >
        {/* Main content */}
        <div className="compose:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] relative mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-[var(--grid-gap)]">
          {/* Left: first screen + About text */}
          <section className="compose:z-10 compose:items-start relative z-30 flex w-full flex-col items-center">
            {/* First screen — mobile mengikuti layout Home/Hero */}
            <div className="compose:flex-col compose:items-start compose:justify-center compose:min-h-[100svh] flex min-h-[92svh] w-full items-center">
              <div className="compose:block compose:py-0 grid w-full grid-cols-1 items-center gap-[var(--stack-gap)] pt-8 pb-4">
                {/* Identity + menu */}
                <div className="compose:text-left w-full text-center">
                  <IdentityHeading transitionScope="about" />

                  {/* Mobile fixed positioning, desktop normal positioning */}
                  <div
                    className="compose:relative compose:bottom-auto compose:left-auto compose:z-auto compose:translate-x-0 fixed bottom-6 left-1/2 z-50 -translate-x-1/2"
                    style={{
                      paddingBottom: "env(safe-area-inset-bottom, 0px)",
                    }}
                  >
                    {/* Wrapper koreografi asli */}
                    <div
                      className={
                        menuPhase === "dismissed"
                          ? "pointer-events-none -translate-x-[200vw]"
                          : menuPhase === "exiting"
                            ? "pointer-events-none"
                            : coldEnter
                              ? "cold-in-right"
                              : ""
                      }
                    >
                      <div
                        ref={menuRef}
                        className="compose:mt-12 compose:justify-start mt-0 flex items-center justify-center gap-2"
                      >
                        <MenuButton
                          defaultOpen
                          onMainClick={handleBackHome}
                          dismissOnOutsideClick={false}
                          onEscape={handleBackHome}
                          triggerIcon={ChevronLeft}
                          activeIcon={ChevronLeft}
                          triggerLabel="Home"
                          options={contactOptions}
                          viewTransitionName="contact-menu"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile: FlipCard interaktif (tablet portrait keeps this) */}
                <div className="compose:hidden mt-4 flex w-full flex-col items-center justify-center">
                  <div
                    className={[
                      "flex h-[var(--flipcard-shell-height)] w-full flex-col items-center",
                      showFlipcardEnter ? "flipcard-enter" : "opacity-0",
                      leaving ? "flipcard-exit" : "",
                    ].join(" ")}
                  >
                    <FlipCard
                      front={
                        /* Kedua gambar theme sudah ada di DOM: swap hanya
                           mengubah opacity, tidak memicu decode ulang. */
                        <div className="relative h-full w-full overflow-hidden rounded-[22px]">
                          <img
                            src="/projects/front2-mobile.webp"
                            alt=""
                            aria-hidden="true"
                            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                              resolvedTheme === "dark"
                                ? "opacity-0"
                                : "opacity-100"
                            }`}
                          />
                          <img
                            src="/projects/front1-mobile.webp"
                            alt="Front preview"
                            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                              resolvedTheme === "dark"
                                ? "opacity-100"
                                : "opacity-0"
                            }`}
                          />
                        </div>
                      }
                      back={
                        /* Sama seperti front: kedua gambar theme stacking,
                           swap hanya mengubah opacity (tanpa decode ulang). */
                        <div className="bg-foreground relative h-full w-full overflow-hidden rounded-[22px]">
                          <img
                            src="/projects/back2-mobile.webp"
                            alt=""
                            aria-hidden="true"
                            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${
                              resolvedTheme === "dark"
                                ? "opacity-0"
                                : "opacity-100"
                            }`}
                          />
                          <img
                            src="/projects/back1-mobile.webp"
                            alt="Back preview"
                            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${
                              resolvedTheme === "dark"
                                ? "opacity-100"
                                : "opacity-0"
                            }`}
                          />
                        </div>
                      }
                      axis="x"
                      width="var(--flipcard-width)"
                      height="var(--flipcard-height)"
                      radius={22}
                      background={
                        resolvedTheme === "dark" ? "#1f1f1f" : "#e9e9e7"
                      }
                      color={resolvedTheme === "dark" ? "#ededed" : "#171717"}
                      shadow={!lowEnd}
                      glare={!lowEnd}
                      hoverScale={1.02}
                    />

                    <p className="text-muted compose:hidden mt-4 text-center text-[length:var(--text-fluid-xs)] leading-4">
                      Tap the card
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Teks About — nge-peek sebagai petunjuk scroll */}
            <motion.div
              initial={{ opacity: 0, y: 64 }}
              animate={
                leaving
                  ? { opacity: 0, y: 80 }
                  : textAboutRevealed
                    ? { opacity: 1, y: 0 }
                    : { opacity: 0, y: 64 }
              }
              transition={
                leaving
                  ? { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
                  : textAboutRevealed
                    ? { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
                    : { duration: 0 }
              }
              className="pb:12 compose:-mt-[72px] compose:w-[120%] compose:pb-24 -mt-[40px] w-full"
            >
              <div
                className="font-regular text-[length:var(--text-fluid-about)] [&_em]:italic [&_strong]:font-semibold"
                dangerouslySetInnerHTML={{
                  __html: about.intro,
                }}
              />
              <div className="mt-10">
                <p className="font-regular text-[length:var(--text-fluid-sm)]">
                  Worked with:
                </p>
                <ul className="font-regular text-muted mt-3 flex flex-col gap-1 text-[length:var(--text-fluid-about)]">
                  {about.collaborations.map((collab) => (
                    <li key={collab.slug}>
                      {collab.href ? (
                        <a
                          href={collab.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => playSound("buttonclick")}
                          className="cursor-pointer transition-colors"
                          style={
                            collab.hoverColor
                              ? ({
                                  "--hover-color": collab.hoverColor,
                                } as React.CSSProperties)
                              : undefined
                          }
                          onMouseEnter={(e) => {
                            if (collab.hoverColor) {
                              e.currentTarget.style.color = collab.hoverColor;
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (collab.hoverColor) {
                              e.currentTarget.style.color = "";
                            }
                          }}
                        >
                          {collab.name}
                        </a>
                      ) : (
                        <span className="text-muted cursor-default select-none">
                          {collab.name}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div
                className="font-regular mt-10 text-[length:var(--text-fluid-about)] [&_em]:italic [&_strong]:font-semibold"
                dangerouslySetInnerHTML={{
                  __html: about.closing,
                }}
              />

              <div
                className="mt-16 text-[length:var(--text-fluid-xs)] [&_em]:italic [&_strong]:font-semibold"
                dangerouslySetInnerHTML={{
                  __html: about.footer,
                }}
              />
            </motion.div>

            {/* Fade mobile — lebih pendek, tetap menempel di bawah viewport */}
            <div
              aria-hidden="true"
              className="from-surface via-surface/80 compose:hidden pointer-events-none fixed inset-x-0 bottom-0 z-40 h-48 bg-gradient-to-t to-transparent"
            />

            {/* Fade desktop — fixed di bawah viewport, panel kiri */}
            <div
              aria-hidden="true"
              className="from-surface compose:block pointer-events-none fixed inset-x-0 bottom-0 z-20 hidden h-40 bg-gradient-to-t to-transparent"
            />
          </section>

          {/* Right: Lanyard sticky — desktop composition only */}
          <section className="compose:block relative hidden w-full">
            <div className="sticky top-0 flex h-[100svh] items-center justify-center">
              <motion.div
                initial={false}
                animate={leaving ? { opacity: 0 } : { opacity: 1 }}
                transition={{
                  duration: GHOST_CARD_DURATION / 1000,
                  ease: [0.45, 0, 0.55, 1],
                }}
                className="fixed inset-0 z-[5]"
              >
                {isDesktop && (
                  <Lanyard
                    theme={resolvedTheme}
                    strapLength={0.5}
                    interactive
                    size={0.6}
                  />
                )}
              </motion.div>

              {/* Disabled EnterCard to prevent ghost card double animation */}
              {/* {leaving && ghostProject && isDesktop && (
                <EnterCard
                  project={ghostProject}
                  onReady={() => setCardLanded(true)}
                  carouselCenterY={carouselBounds?.centerY}
                />
              )} */}
            </div>
          </section>
        </div>

        {/* Mobile: kertas di bawah konten */}
        <div className="compose:hidden mx-auto w-full max-w-[1440px] px-4 pb-24">
          <div className="relative mx-auto w-full max-w-[270px]">
            {leaving && ghostProject && !isDesktop && (
              <EnterCard
                project={ghostProject}
                onReady={() => setCardLanded(true)}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
