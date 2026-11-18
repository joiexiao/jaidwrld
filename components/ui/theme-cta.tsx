"use client";

import { useCallback, useEffect, useRef } from "react";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";

import { useTheme } from "@/hooks/use-theme";
import {
  getPerformanceTier,
  prefersReducedMotion,
} from "@/lib/device-capability";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { setLanyardPaused } from "@/lib/lanyard-motion";

type ThemeCtaProps = {
  className?: string;
};

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
};

type DocumentWithViewTransitions = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

export default function ThemeCta({ className = "" }: ThemeCtaProps) {
  const { theme, setTheme } = useTheme();

  const isDark = theme === "dark";

  const buttonRef = useRef<HTMLButtonElement>(null);
  const isTransitioningRef = useRef(false);
  const activeAnimRef = useRef<Animation | null>(null);

  const duration = 500;

  const cancelAnim = useCallback(() => {
    activeAnimRef.current?.cancel();
    activeAnimRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelAnim();

      const root = document.documentElement;

      if (root.dataset.magicuiThemeVt !== "active") return;

      delete root.dataset.magicuiThemeVt;
    };
  }, [cancelAnim]);

  const toggleTheme = useCallback(() => {
    const button = buttonRef.current;
    const root = document.documentElement;

    if (
      !button ||
      isTransitioningRef.current ||
      root.dataset.magicuiThemeVt === "active"
    ) {
      return;
    }

    playSound("buttonclick");

    const nextTheme = isDark ? "light" : "dark";

    const applyTheme = () => {
      root.dataset.theme = nextTheme;
      setTheme(nextTheme);
    };

    const viewTransitionDocument = document as DocumentWithViewTransitions;

    const startViewTransition = viewTransitionDocument.startViewTransition;

    const tier = getPerformanceTier();

    // Low-end dan reduce-motion langsung swap. View Transition menyalin
    // seluruh halaman jadi snapshot; di device lambat biayanya bisa belasan
    // detik dan selama itu tombol terkunci. Warna tetap halus lewat
    // transition-colors yang sudah ada di komponen.
    if (
      typeof startViewTransition !== "function" ||
      tier === "low" ||
      prefersReducedMotion()
    ) {
      applyTheme();
      return;
    }

    // Batas waktu supaya transisi tidak pernah menahan lock lebih lama dari
    // yang wajar. Kalau browser telat menyiapkan snapshot, theme tetap masuk
    // dan snapshot dilepas lewat skipTransition().
    const readyTimeout = tier === "medium" ? 700 : 450;
    const finishTimeout = tier === "medium" ? 2500 : 1500;

    root.dataset.magicuiThemeVt = "active";

    let settled = false;
    const timers: { ready?: number; finish?: number } = {};
    let transition: ViewTransitionLike | null = null;

    const cleanup = () => {
      if (settled) return;

      settled = true;

      if (timers.ready !== undefined) window.clearTimeout(timers.ready);
      if (timers.finish !== undefined) window.clearTimeout(timers.finish);

      isTransitioningRef.current = false;

      // Snapshot sudah dilepas: aman memulihkan simulasi Lanyard dari pose
      // yang sama persis dengan yang terlihat selama transisi.
      setLanyardPaused(false);

      delete root.dataset.magicuiThemeVt;

      cancelAnim();
    };

    const abort = () => {
      try {
        transition?.skipTransition?.();
      } catch {
        // skipTransition tidak wajib ada di semua browser.
      }

      cleanup();
    };

    isTransitioningRef.current = true;

    // Bekukan fisika sebelum old snapshot di-capture. Kalau tidak, canvas
    // akan loncat ke pose baru begitu snapshot VT dihapus.
    setLanyardPaused(true);

    try {
      // applyTheme mengubah data-theme langsung di DOM, jadi snapshot baru
      // tetap menangkap warna tema tanpa flushSync React yang mahal.
      transition = startViewTransition.call(document, applyTheme);
    } catch {
      cleanup();
      applyTheme();
      return;
    }

    if (!transition) {
      cleanup();
      applyTheme();
      return;
    }

    const activeTransition = transition;

    timers.finish = window.setTimeout(abort, finishTimeout);

    // Release transition lock when the transition finishes.
    activeTransition.finished.finally(cleanup).catch(() => {});

    timers.ready = window.setTimeout(abort, readyTimeout);

    // Start circular reveal after the new snapshot is ready.
    activeTransition.ready
      .then(() => {
        if (timers.ready !== undefined) window.clearTimeout(timers.ready);

        // Transisi sudah di-skip (timeout atau dokumen hidden): jangan bikin
        // animasi clip di atas snapshot yang sudah dilepas.
        if (settled) return;

        const { left, top, width, height } = button.getBoundingClientRect();

        const centerX = left + width / 2;
        const centerY = top + height / 2;

        const maxDistance = Math.hypot(
          Math.max(centerX, window.innerWidth - centerX),
          Math.max(centerY, window.innerHeight - centerY),
        );

        const animation = root.animate(
          {
            clipPath: [
              `circle(0px at ${centerX}px ${centerY}px)`,
              `circle(${maxDistance}px at ${centerX}px ${centerY}px)`,
            ],
          },
          {
            duration,
            easing: "ease-in-out",
            pseudoElement: "::view-transition-new(root)",
          },
        );

        activeAnimRef.current = animation;
      })
      .catch(() => {
        if (timers.ready !== undefined) window.clearTimeout(timers.ready);

        // Theme sudah diterapkan. Lepas lock tanpa reveal daripada menunggu
        // `finished` yang mungkin tidak pernah settle.
        cleanup();
      });
  }, [isDark, setTheme, cancelAnim]);

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      onClick={toggleTheme}
      className={cn(
        "border-foreground/10 bg-strong text-foreground inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors duration-300",
        className,
      )}
    >
      <SolarSwitch isDark={isDark} />
    </button>
  );
}

type SolarSwitchProps = {
  isDark: boolean;
};

function SolarSwitch({ isDark }: SolarSwitchProps) {
  const duration = 0.7;

  const scaleMoon = useMotionValue(isDark ? 1 : 0);
  const scaleSun = useMotionValue(isDark ? 0 : 1);

  const pathLengthMoon = useTransform(scaleMoon, [0.6, 1], [0, 1]);

  const pathLengthSun = useTransform(scaleSun, [0.6, 1], [0, 1]);

  // Animate both MotionValues when the theme changes.
  useEffect(() => {
    const moonAnimation = animate(scaleMoon, isDark ? 1 : 0, {
      duration,
    });

    const sunAnimation = animate(scaleSun, isDark ? 0 : 1, {
      duration,
    });

    return () => {
      moonAnimation.stop();
      sunAnimation.stop();
    };
  }, [isDark, scaleMoon, scaleSun]);

  return (
    <motion.svg
      width="16"
      height="16"
      viewBox="0 0 25 25"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Sun center */}
      <motion.path
        d="M12.4058 17.7625C15.1672 17.7625 17.4058 15.5239 17.4058 12.7625C17.4058 10.0011 15.1672 7.76251 12.4058 7.76251C9.64434 7.76251 7.40576 10.0011 7.40576 12.7625C7.40576 15.5239 9.64434 17.7625 12.4058 17.7625Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      {/* Sun rays */}
      <motion.path
        d="M12.4058 1.76251V3.76251"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M12.4058 21.7625V23.7625"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M4.62598 4.98248L6.04598 6.40248"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M18.7656 19.1225L20.1856 20.5425"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M1.40576 12.7625H3.40576"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M21.4058 12.7625H23.4058"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M4.62598 20.5425L6.04598 19.1225"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      <motion.path
        d="M18.7656 6.40248L20.1856 4.98248"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSun,
          scale: scaleSun,
        }}
      />

      {/* Moon */}
      <motion.path
        d="M21.1918 13.2013C21.0345 14.9035 20.3957 16.5257 19.35 17.8781C18.3044 19.2305 16.8953 20.2571 15.2875 20.8379C13.6797 21.4186 11.9398 21.5294 10.2713 21.1574C8.60281 20.7854 7.07479 19.9459 5.86602 18.7371C4.65725 17.5283 3.81774 16.0003 3.4457 14.3318C3.07367 12.6633 3.18451 10.9234 3.76526 9.31561C4.346 7.70783 5.37263 6.29868 6.72501 5.25307C8.07739 4.20746 9.69959 3.56862 11.4018 3.41132C10.4052 4.75958 9.92564 6.42077 10.0503 8.09273C10.175 9.76469 10.8957 11.3364 12.0812 12.5219C13.2667 13.7075 14.8384 14.4281 16.5104 14.5528C18.1823 14.6775 19.8435 14.1979 21.1918 13.2013Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthMoon,
          scale: scaleMoon,
        }}
      />
    </motion.svg>
  );
}
