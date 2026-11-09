"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import { LayoutGroup, motion, type Variants } from "framer-motion";

import {
  MailPen,
  MessageCircle,
  MessageCircleHeart,
  UserRoundSearch,
  X,
} from "lucide-react";

import PortfolioButton from "@/components/ui/PortfolioButton";
import MenuButton from "@/components/ui/menu-button";

import { contactOptions } from "@/content/contact";

import IdentityHeading from "@/components/portfolio/identity-heading";

import { COMPOSITION_QUERY } from "@/lib/responsive";

import { isPhaseAtLeast, useIntro } from "@/components/portfolio/intro";

import {
  peekTransitionContext,
  BUTTON_EXIT_DURATION,
  orchestrateExitToAbout,
  type ExitAnimation,
  type NavIntent,
} from "@/components/portfolio/nav-intent";

type HeroIdentityProps = {
  onOpenAbout: () => void;
  showActions?: boolean;
  projectExiting?: boolean;
  projectEntryKey?: number;
  returnIntent?: NavIntent | null;
  transitionScope?: "project" | "about";
};

// ---------------------------------------------------------------------------
// Project return entry
// ---------------------------------------------------------------------------

// Status / Name / Role:
// 765ms delay + 34ms stagger.
const projectActionsItemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 18,
  },

  visible: {
    opacity: 1,
    y: 0,
    transition: {
      delay: 0.267, // 765ms + 3 x 34ms
      duration: 0.48,
      ease: [0.25, 0.8, 0.25, 1],
    },
  },
};

// ---------------------------------------------------------------------------
// Original homepage intro animations
// ---------------------------------------------------------------------------

const groupVariants: Variants = {
  hidden: {
    transition: {
      staggerChildren: 0,
      staggerDirection: -1,
    },
  },

  visible: {
    transition: {
      staggerChildren: 0,
      delayChildren: 0,
    },
  },
};

const itemVariants: Variants = {
  hidden: {
    opacity: 0,
    x: -24,
    scale: 0.92,
  },

  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: {
      duration: 0.35,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

// ---------------------------------------------------------------------------
// Original Home <-> About return animation
// ---------------------------------------------------------------------------

const aboutReturnItemVariants: Variants = {
  hidden: {
    opacity: 0,
    x: -56,
    y: 0,
    scale: 1,
  },

  visible: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.48,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

const coldReturnGroupVariants: Variants = {
  idle: {},
  hidden: {},
  visible: {},
  exit: {},
};

const layoutTransition = {
  type: "spring" as const,
  stiffness: 150,
  damping: 20,
  mass: 1,
};

export default function HeroIdentity({
  onOpenAbout,
  showActions = true,
  projectExiting = false,
  projectEntryKey = 0,
  returnIntent = null,
  transitionScope = "project",
}: HeroIdentityProps) {
  const { phase, active, advance } = useIntro();

  const showButtons = isPhaseAtLeast(phase, "chrome") && showActions;

  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const [actionsPhase, setActionsPhase] = useState<
    "idle" | "exiting" | "dismissed"
  >("idle");

  // Project entry aktif selama Home berada pada sesi return Project.
  // Tidak berubah menjadi false setelah timer.
  const isProjectEntry = projectEntryKey > 0 && returnIntent !== "home-cold";

  const isAboutHomeReturn = returnIntent === "home-cold" && !projectExiting;

  const shouldAnimateReturn = isAboutHomeReturn;

  const actionsRef = useRef<HTMLDivElement>(null);
  const aboutExitAnimationRef = useRef<Animation | null>(null);
  const navStartedRef = useRef(false);
  const menuWasOpenRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(COMPOSITION_QUERY);
    const update = () => setIsMobile(!media.matches);

    update();
    media.addEventListener("change", update);

    return () => {
      media.removeEventListener("change", update);
    };
  }, []);

  // Bersihkan WAAPI About ketika Project mengambil alih.
  useLayoutEffect(() => {
    if (!projectExiting) return;

    aboutExitAnimationRef.current?.cancel();
    aboutExitAnimationRef.current = null;

    setActionsPhase("idle");

    navStartedRef.current = false;
    menuWasOpenRef.current = false;
  }, [projectExiting]);

  // Bersihkan WAAPI lama dan reset tombol setelah kembali dari route.
  useLayoutEffect(() => {
    if (returnIntent !== "home-cold" && returnIntent !== "home-from-project") {
      return;
    }

    aboutExitAnimationRef.current?.cancel();
    aboutExitAnimationRef.current = null;

    setActionsPhase("idle");

    navStartedRef.current = false;
    menuWasOpenRef.current = false;
  }, [returnIntent, projectEntryKey]);

  const navigateCold = useCallback(() => {
    setActionsPhase("dismissed");
    onOpenAbout();
  }, [onOpenAbout]);

  const handleAboutClick = useCallback(() => {
    const currentIntent = peekTransitionContext()?.intent;

    if (
      projectExiting ||
      currentIntent === "project-open" ||
      navStartedRef.current ||
      actionsPhase !== "idle"
    ) {
      return;
    }

    menuWasOpenRef.current = false;

    const node = actionsRef.current;

    const exitAnimations: ExitAnimation[] = node
      ? [
          {
            name: "button-exit",

            run: () => {
              const currentNode = actionsRef.current;

              if (!currentNode) return null;

              const animation = currentNode.animate(
                [
                  {
                    opacity: 1,
                    transform: "translateX(0px)",
                  },
                  {
                    opacity: 0,
                    transform: "translateX(-56px)",
                  },
                ],
                {
                  duration: BUTTON_EXIT_DURATION,
                  easing: "cubic-bezier(0.45, 0, 0.55, 1)",
                  fill: "forwards",
                },
              );

              aboutExitAnimationRef.current = animation;

              return animation;
            },
          },
        ]
      : [];

    navStartedRef.current = true;
    setActionsPhase("exiting");

    orchestrateExitToAbout(navigateCold, exitAnimations);
  }, [projectExiting, actionsPhase, navigateCold]);

  const actionsVariants = isAboutHomeReturn
    ? coldReturnGroupVariants
    : groupVariants;

  const actionItemVariants = isAboutHomeReturn
    ? aboutReturnItemVariants
    : itemVariants;

  return (
    <div
      key={projectEntryKey}
      className="relative mx-auto flex w-full max-w-[42rem] flex-col items-center text-center compose:max-w-none compose:items-start compose:text-left"
    >
      <IdentityHeading
        projectEntry={isProjectEntry}
        projectExiting={projectExiting}
        transitionScope={transitionScope}
      />

      {/* Actions positioning */}
      <div className={`fixed inset-x-0 bottom-6 z-40 flex w-full justify-center compose:relative compose:inset-auto compose:z-auto compose:block${showButtons ? "" : " pointer-events-none"}`}>
        <div
          className={
            projectExiting
              ? "pointer-events-none"
              : actionsPhase === "dismissed"
                ? "pointer-events-none -translate-x-[200vw]"
                : actionsPhase === "exiting"
                  ? "pointer-events-none"
                  : undefined
          }
        >
          <LayoutGroup id="hero-identity-actions">
            {/* Project entry controller untuk seluruh tombol. */}
            <motion.div
              style={{
                viewTransitionName: "hero-home-actions",
              }}
              initial={isProjectEntry ? "visible" : false}
              animate={isProjectEntry ? "visible" : undefined}
              variants={isProjectEntry ? projectActionsItemVariants : undefined}
              layoutId="hero-home-actions"
              transition={
                isProjectEntry ? { duration: 0, delay: 0 } : undefined
              }
            >
              {/* Controller tombol asli untuk intro dan About. */}
              <motion.div
                ref={actionsRef}
                inherit={!isProjectEntry}
                layout={isProjectEntry ? false : isMobile ? "position" : false}
                transition={
                  !isProjectEntry && isMobile
                    ? { layout: layoutTransition }
                    : undefined
                }
                className="mt-0 flex items-center gap-2 compose:mt-12"
                initial={
                  isProjectEntry
                    ? false
                    : active || shouldAnimateReturn
                      ? "hidden"
                      : false
                }
                animate={
                  isProjectEntry
                    ? undefined
                    : shouldAnimateReturn
                      ? "visible"
                      : showButtons
                        ? "visible"
                        : "hidden"
                }
                variants={isProjectEntry ? undefined : actionsVariants}
                onAnimationComplete={(definition) => {
                  if (
                    definition === "visible" &&
                    !isProjectEntry &&
                    !shouldAnimateReturn
                  ) {
                    advance("chrome");
                  }
                }}
              >
                {/* About */}
                <motion.div
                  data-menu-dismiss-ignore
                  variants={isProjectEntry ? undefined : actionItemVariants}
                  onPointerDownCapture={() => {
                    menuWasOpenRef.current = menuOpen;
                  }}
                >
                  <PortfolioButton
                    text={false}
                    icon={UserRoundSearch}
                    aria-label="About"
                    idleLabel="About"
                    showHoverLabel
                    hoverLabel="About"
                    onClick={handleAboutClick}
                  />
                </motion.div>

                {/* Contact */}
                <motion.div
                  variants={isProjectEntry ? undefined : actionItemVariants}
                >
                  <MenuButton
                    triggerIcon={MessageCircle}
                    activeIcon={X}
                    triggerLabel="Contact"
                    options={contactOptions}
                    open={menuOpen}
                    onOpenChange={setMenuOpen}
                    viewTransitionName="contact-menu"
                  />
                </motion.div>
              </motion.div>
            </motion.div>
          </LayoutGroup>
        </div>
      </div>
    </div>
  );
}
