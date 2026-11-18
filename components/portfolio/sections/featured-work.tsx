"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import ProjectCarousel from "@/components/portfolio/carousel";
import { isPhaseAtLeast, useIntro } from "@/components/portfolio/intro";
import {
  setCarouselBounds,
  CAROUSEL_EXIT_DURATION,
  subscribeNavAnimation,
  peekTransitionContext,
  type AnimationPhase,
} from "@/components/portfolio/nav-intent";
import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";
import {
  dismissIdleHint,
  isIdleHintDismissed,
} from "@/components/ui/idle-hints";
import type { Project } from "@/types/project";
import { playSound } from "@/lib/sound";

type FeaturedWorkProps = {
  projects: Project[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  closing: boolean;
  onOpen: () => void;
  onCollapseComplete?: () => void;
  onPrefetch: () => void;
  aboutExit?: boolean;
  onAboutExit?: () => void;
  showCarousel?: boolean;
};

const FAN_CLOSE_MS = 300;
const PROJECT_RETURN_MORPH_MS = 450;
const EXPLORE_HINT_KEY = "featured-work-explore";

type ReturnFanPhase = "closed" | "idle";

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 48, x: 0 },
  visible: { opacity: 1, y: 0, x: 0 },
  aboutReturnSlideIn: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
    },
  },
  exitRight: {
    opacity: 0,
    x: "110vw",
    y: 0,
    transition: {
      duration: CAROUSEL_EXIT_DURATION / 1000,
      ease: [0.4, 0, 1, 1],
    },
  },
};

const dotsGroupVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: 0.6,
      staggerChildren: 0.12,
    },
  },
};

const dotVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.35,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export default function FeaturedWork({
  projects,
  activeIndex,
  onActiveIndexChange,
  closing,
  onOpen,
  onCollapseComplete,
  onPrefetch,
  aboutExit = false,
  onAboutExit,
  showCarousel = true,
}: FeaturedWorkProps) {
  const { phase, active, advance } = useIntro();
  const isCard = isPhaseAtLeast(phase, "card");

  // Video carousel baru boleh berputar setelah card rise selesai. `!active`
  // jadi fallback untuk reduced-motion dan kembali dari project (intro tidak
  // diputar ulang, jadi card langsung dianggap sudah terlihat).
  const [cardsRevealed, setCardsRevealed] = useState(() => !active);

  const initialIntent = peekTransitionContext()?.intent;
  const [coldReturn, setColdReturn] = useState(
    () => initialIntent === "home-from-project",
  );
  const [aboutReturn, setAboutReturn] = useState(
    () => initialIntent === "home-cold",
  );
  const [returnAnimationKey, setReturnAnimationKey] = useState(() =>
    initialIntent === "home-from-project" || initialIntent === "home-cold"
      ? 1
      : 0,
  );

  const carouselWrapperRef = useRef<HTMLDivElement>(null);
  const [fanClosed, setFanClosed] = useState(false);
  const [dotsTop, setDotsTop] = useState<number | null>(null);
  const [returnFanPhase, setReturnFanPhase] =
    useState<ReturnFanPhase>("closed");
  const [orchestratedExit, setOrchestratedExit] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(() =>
    isIdleHintDismissed(EXPLORE_HINT_KEY),
  );

  const handleInteract = useCallback(() => {
    dismissIdleHint(EXPLORE_HINT_KEY);
    setHintDismissed(true);
  }, []);

  // morphClose (radius dari expanded) bertahan sedikit lebih lama dari
  // timer fan (450ms) agar class tidak lepas sebelum View Transition selesai.
  const [morphCloseActive, setMorphCloseActive] = useState(
    () => initialIntent === "home-from-project",
  );

  // Restart timer setiap kali kembali dari project, termasuk saat Home
  // dipulihkan dari route cache dan state coldReturn sebelumnya masih true.
  useEffect(() => {
    if (!coldReturn) return;

    setReturnFanPhase("closed");
    const timer = window.setTimeout(() => {
      setReturnFanPhase("idle");
    }, PROJECT_RETURN_MORPH_MS);

    return () => window.clearTimeout(timer);
  }, [coldReturn, returnAnimationKey]);

  // Lepas class radius kotak setelah morph card benar-benar selesai, supaya
  // card live kembali ke radius normal tepat saat View Transition berakhir.
  useEffect(() => {
    if (!coldReturn) return;

    let cancelled = false;

    void waitForProjectCoverMorph().then(() => {
      if (cancelled) return;
      setMorphCloseActive(false);
    });

    return () => {
      cancelled = true;
    };
  }, [coldReturn, returnAnimationKey]);

  const fanOpen = coldReturn
    ? false
    : active && isPhaseAtLeast(phase, "reveal") && !fanClosed;

  // panel-exit hanya menggerakkan carousel untuk Home → About.
  // Project → Home menggunakan shared card transition, bukan exitRight.
  useEffect(() => {
    const unsubscribe = subscribeNavAnimation((navPhase: AnimationPhase) => {
      const intent = peekTransitionContext()?.intent;

      // Transisi sebelumnya dibatalkan.
      if (navPhase === "idle") {
        setOrchestratedExit(false);
        return;
      }

      if (navPhase === "panel-exit" && intent === "about-cold") {
        setOrchestratedExit(true);
        return;
      }

      if (navPhase !== "navigating") return;

      // Jangan matikan slide-out carousel saat navigasi hero → about dimulai.
      // Mematikannya di sini membuat `animate` berbalik ke "visible" selama
      // beberapa frame sebelum `aboutExit` menyusul → terlihat sebagai pause.
      if (intent !== "about-cold") {
        setOrchestratedExit(false);
      }

      if (intent === "home-from-project") {
        setColdReturn(true);
        setAboutReturn(false);
        setReturnFanPhase("closed");
        setMorphCloseActive(true);
        window.setTimeout(() => setMorphCloseActive(false), 550);
        setReturnAnimationKey((key) => key + 1);
      } else if (intent === "home-cold") {
        setColdReturn(false);
        setAboutReturn(true);
        setReturnAnimationKey((key) => key + 1);
      }
    });

    return unsubscribe;
  }, []);

  const fanCloseTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const wrapper = carouselWrapperRef.current;
    if (!wrapper) return;

    const update = () => {
      const media = wrapper.querySelector<HTMLElement>(
        "[data-active] [data-project-media]",
      );

      if (!media) {
        setDotsTop(wrapper.clientHeight / 2);
        return;
      }

      const slide = media.closest<HTMLElement>("[data-active]");
      const mediaHeight = media.offsetHeight;
      const slideHeight = slide?.offsetHeight ?? mediaHeight;

      // Slide aktif selalu di-center wrapper (top:50% + translateY(-50%)).
      // offsetHeight mengabaikan transform, jadi nilainya stabil saat
      // animasi 3D carousel berjalan.
      setDotsTop(wrapper.clientHeight / 2 - (slideHeight - mediaHeight) / 2);
    };

    update();

    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(wrapper);

    window.addEventListener("resize", update);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (fanCloseTimerRef.current !== null) {
        window.clearTimeout(fanCloseTimerRef.current);
      }
    };
  }, []);

  const handleCardRiseStart = useCallback(() => {
    if (fanCloseTimerRef.current !== null) {
      window.clearTimeout(fanCloseTimerRef.current);
      fanCloseTimerRef.current = null;
    }
  }, []);

  const handleCardRiseComplete = useCallback(() => {
    setFanClosed(true);
    setCardsRevealed(true);

    if (fanCloseTimerRef.current !== null) {
      window.clearTimeout(fanCloseTimerRef.current);
    }

    fanCloseTimerRef.current = window.setTimeout(() => {
      advance("card");
      fanCloseTimerRef.current = null;
    }, FAN_CLOSE_MS);
  }, [advance]);

  useEffect(() => {
    if (aboutExit && carouselWrapperRef.current) {
      const wrapperRect = carouselWrapperRef.current.getBoundingClientRect();
      const media = carouselWrapperRef.current.querySelector<HTMLElement>(
        "[data-active] [data-project-media]",
      );
      const rect = media?.getBoundingClientRect() ?? wrapperRect;

      setCarouselBounds({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        centerY: rect.top + rect.height / 2,
      });
    }
  }, [aboutExit]);

  const activeProject = projects[activeIndex];
  if (!activeProject) return null;

  const returnClosing = coldReturn && returnFanPhase === "closed";
  const playbackEnabled = cardsRevealed || !active;

  return (
    <div
      ref={carouselWrapperRef}
      className="relative flex w-full flex-col items-center"
    >
      <div className="relative w-full">
        <motion.div
          key={returnAnimationKey}
          className="relative z-10 w-full"
style={{ pointerEvents: isCard ? "auto" : "none" }}
          initial={
            !showCarousel
              ? { opacity: 1, x: 0 }
              : coldReturn
                ? { opacity: 1, y: 0, x: 0 }
                : aboutReturn
                  ? { opacity: 1, x: "100vw" }
                  : active
                    ? "hidden"
                    : false
          }
          animate={
            aboutExit || orchestratedExit
              ? "exitRight"
              : aboutReturn
                ? "aboutReturnSlideIn"
                : coldReturn
                  ? "visible"
                  : isCard
                    ? "visible"
                    : "hidden"
          }
          variants={cardVariants}
          transition={{
            layout: {
              duration: 1.4,
              ease: [0.16, 1, 0.3, 1],
            },
          }}
          onAnimationComplete={(definition) => {
            if (definition === "exitRight") {
              setOrchestratedExit(false);
              onAboutExit?.();
              return;
            }

            if (definition === "visible") {
              handleCardRiseComplete();
            }
          }}
          onAnimationStart={(definition) => {
            if (definition === "visible" && !coldReturn) {
              handleCardRiseStart();
            }
          }}
        >
          <ProjectCarousel
            projects={projects}
            activeIndex={activeIndex}
            onActiveIndexChange={onActiveIndexChange}
            closing={closing || returnClosing}
            morphClose={morphCloseActive}
            onOpen={() => {
              playSound("woosh");
              onOpen();
            }}
            onCollapseComplete={onCollapseComplete}
            onPrefetch={onPrefetch}
            onInteract={handleInteract}
            previewFan={fanOpen}
            enableLayoutId={!aboutReturn}
            interactive={isCard}
            playbackEnabled={playbackEnabled}
          />

          <AnimatePresence>
            {!hintDismissed &&
              !closing &&
              isCard &&
              !aboutExit &&
              !orchestratedExit && (
                <motion.p
                  key="explore-hint"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="text-foreground/60 pointer-events-none absolute top-full left-1/2 mt-0 -translate-x-1/2 text-[length:var(--text-fluid-xs)] whitespace-nowrap compose:mt-8"
                >
                  Scroll or click to explore
                </motion.p>
              )}
          </AnimatePresence>
        </motion.div>
      </div>

      {projects.length > 1 && (
        <motion.div
          key={`desktop-dots-${returnAnimationKey}`}
          className="absolute right-[-20px] hidden -translate-y-1/2 flex-col items-center gap-3 compose:flex"
          style={{ top: dotsTop ?? "50%" }}
          initial={active ? "hidden" : false}
          animate={
            aboutExit || orchestratedExit
              ? "hidden"
              : isCard
                ? "visible"
                : "hidden"
          }
          variants={dotsGroupVariants}
        >
          {projects.map((project, index) => (
            <motion.button
              key={project.slug}
              type="button"
              variants={dotVariants}
              aria-label={`Show ${project.name}`}
              aria-current={activeIndex === index ? "true" : undefined}
              onClick={() => {
                handleInteract();
                onActiveIndexChange(index);
              }}
              className={`size-1.5 rounded-full transition-all duration-300 ${
                activeIndex === index
                  ? "bg-foreground scale-110"
                  : "bg-border hover:bg-muted"
              }`}
            />
          ))}
        </motion.div>
      )}

      {projects.length > 1 && (
        <motion.div
          key={`mobile-dots-${returnAnimationKey}`}
          className="absolute right-[-5px] flex -translate-y-1/2 flex-col items-center gap-3 compose:hidden"
          style={{ top: dotsTop ?? "50%" }}
          initial={active ? "hidden" : false}
          animate={
            aboutExit || orchestratedExit
              ? "hidden"
              : isCard
                ? "visible"
                : "hidden"
          }
          variants={dotsGroupVariants}
        >
          {projects.map((project, index) => (
            <motion.button
              key={project.slug}
              type="button"
              variants={dotVariants}
              aria-label={`Show ${project.name}`}
              aria-current={activeIndex === index ? "true" : undefined}
              onClick={() => {
                handleInteract();
                onActiveIndexChange(index);
              }}
              className={`size-1.5 rounded-full transition-all ${
                activeIndex === index ? "bg-foreground" : "bg-border"
              }`}
            />
          ))}
        </motion.div>
      )}
    </div>
  );
}
