"use client";

import { useCallback } from "react";
import { motion, type Variants } from "framer-motion";

import TextType from "@/components/animation/TextType";

import { isPhaseAtLeast, useIntro } from "@/components/portfolio/intro";

type IdentityHeadingProps = {
  projectEntry?: boolean;
  projectExiting?: boolean;
  transitionScope?: "project" | "about";
};

// Parent untuk tiga item: Status, Name, Role.
const projectHeadingContainerVariants: Variants = {
  hidden: {
    transition: {
      delayChildren: 0.165,
      staggerChildren: 0.034,
    },
  },

  visible: {
    transition: {
      delayChildren: 0.165,
      staggerChildren: 0.034,
    },
  },
};

// Animasi entry item.
const projectItemVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 18,
  },

  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.25, 0.8, 0.25, 1],
    },
  },
};

// Intro homepage asli.
const headingVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.4,
  },

  half: {
    opacity: 1,
    scale: 0.5,
    transition: {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
    },
  },

  full: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

// Status intro homepage asli.
const statusVariants: Variants = {
  hidden: {
    opacity: 0,
    x: -24,
    scale: 0.92,
  },

  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
  },
};

export default function IdentityHeading({
  projectEntry = false,
  projectExiting = false,
  transitionScope = "project",
}: IdentityHeadingProps) {
  const { phase, active, advance } = useIntro();

  const handleRoleComplete = useCallback(() => {
    advance("role");
  }, [advance]);

  const headingState = isPhaseAtLeast(phase, "reveal")
    ? "full"
    : isPhaseAtLeast(phase, "name")
      ? "half"
      : "hidden";

  const showStatus = isPhaseAtLeast(phase, "chrome");

  // Namespace Hero <-> Project tetap sama seperti sebelumnya.
  // Namespace Hero <-> About menggunakan nama terpisah.
  const transitionPrefix =
    transitionScope === "about" ? "hero-about" : "hero-home";

  return (
    <motion.div
      className="w-full text-center compose:text-left"
      layout={transitionScope === "about" ? false : "position"}
      transition={
        projectEntry
          ? { duration: 0, delayChildren: 0, staggerChildren: 0 }
          : undefined
      }
      style={{ transformOrigin: "center top" }}
      initial={projectEntry ? "visible" : active ? "hidden" : false}
      animate={projectEntry || projectExiting ? "visible" : headingState}
      variants={
        projectEntry ? projectHeadingContainerVariants : headingVariants
      }
      onAnimationComplete={(definition) => {
        if (projectEntry || projectExiting) return;

        if (definition === "half") {
          advance("name");
        } else if (definition === "full") {
          advance("reveal");
        }
      }}
    >
      {/* Status */}
      <motion.div
        style={{
          viewTransitionName: `${transitionPrefix}-status`,
        }}
        className="text-muted mb-4 flex items-center justify-center gap-2 text-[length:var(--text-fluid-meta)] leading-none tracking-[0.18em] uppercase compose:justify-start"
        initial={projectEntry ? undefined : active ? "hidden" : false}
        animate={projectEntry ? undefined : showStatus ? "visible" : "hidden"}
        variants={projectEntry ? projectItemVariants : statusVariants}
        transition={projectEntry ? { duration: 0 } : undefined}
      >
        <span className="relative inline-flex size-1.5 shrink-0 compose:-translate-y-[1px]">
          {/* Outer Dot */}
          <motion.span
            className="bg-accent absolute inset-0 rounded-full"
            animate={
              projectExiting
                ? {
                    scale: 1,
                    opacity: 1,
                  }
                : {
                    scale: [1, 1.35, 1],
                    opacity: [0.45, 0.9, 0.45],
                  }
            }
            transition={
              projectExiting
                ? { duration: 0 }
                : {
                    duration: 2.4,
                    ease: [0.45, 0, 0.55, 1],
                    repeat: Infinity,
                    repeatType: "mirror",
                  }
            }
          />

          {/* Inner Dot */}
          <motion.span
            className="bg-accent relative size-1.5 rounded-full"
            animate={
              projectExiting
                ? {
                    opacity: 1,
                    scale: 1,
                  }
                : {
                    opacity: [0.35, 1, 0.35],
                    scale: [0.85, 1, 0.85],
                  }
            }
            transition={
              projectExiting
                ? { duration: 0 }
                : {
                    duration: 2.4,
                    ease: [0.45, 0, 0.55, 1],
                    repeat: Infinity,
                    repeatType: "mirror",
                    delay: 0.15,
                  }
            }
          />
        </span>

        <span className="inline-flex items-center leading-none">
          Available for work
        </span>
      </motion.div>

      {/* Name */}
      <motion.h1
        style={{
          viewTransitionName: `${transitionPrefix}-name`,
        }}
        variants={projectEntry ? projectItemVariants : undefined}
        transition={projectEntry ? { duration: 0 } : undefined}
        className="font-regular text-[length:var(--text-fluid-heading-sm)] leading-[1.05] compose:w-[125%] min-[1280px]:w-[140%]"
      >
        Mujahid Azzam Darmawan
      </motion.h1>

      {/* Role */}
      <motion.div
        style={{
          viewTransitionName: `${transitionPrefix}-role`,
        }}
        variants={projectEntry ? projectItemVariants : undefined}
        transition={projectEntry ? { duration: 0 } : undefined}
        className="mt-2"
      >
        <TextType
          as="p"
          text={["UI/UX Designer", "Graphic Designer", "Frontend Developer"]}
          typingSpeed={75}
          deletingSpeed={35}
          pauseDuration={1800}
          initialDelay={500}
          loop
          active={
            !projectExiting && (projectEntry || isPhaseAtLeast(phase, "role"))
          }
          onFirstComplete={handleRoleComplete}
          className="font-regular text-muted text-[length:var(--text-fluid-heading-lg)] leading-[1.1]"
        />
      </motion.div>
    </motion.div>
  );
}
