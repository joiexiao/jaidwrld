"use client";

import { useEffect, useState } from "react";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";

import { isMuted, setMuted } from "@/lib/sound";

export default function SoundToggle() {
  const [muted, setMutedState] = useState(false);

  useEffect(() => {
    setMutedState(isMuted());
  }, []);

  const toggle = () => {
    const next = !muted;

    setMuted(next);
    setMutedState(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={muted ? "Unmute sounds" : "Mute sounds"}
      aria-pressed={muted}
      className="border-foreground/10 bg-strong text-foreground inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors duration-300"
    >
      <SoundIcon muted={muted} />
    </button>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  const duration = 0.7;

  const scaleSound = useMotionValue(muted ? 0 : 1);
  const scaleMute = useMotionValue(muted ? 1 : 0);

  const pathLengthSound = useTransform(scaleSound, [0.6, 1], [0, 1]);

  const pathLengthMute = useTransform(scaleMute, [0.6, 1], [0, 1]);

  useEffect(() => {
    const soundAnimation = animate(scaleSound, muted ? 0 : 1, {
      duration,
    });

    const muteAnimation = animate(scaleMute, muted ? 1 : 0, {
      duration,
    });

    return () => {
      soundAnimation.stop();
      muteAnimation.stop();
    };
  }, [muted, scaleSound, scaleMute]);

  return (
    <motion.svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Speaker */}
      <path
        d="M11 5L6 9H2V15H6L11 19V5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sound wave - inner */}
      <motion.path
        d="M15.54 8.46C16.4774 9.3976 17.004 10.6691 17.004 11.995C17.004 13.3209 16.4774 14.5924 15.54 15.53"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSound,
          scale: scaleSound,
        }}
      />

      {/* Sound wave - outer */}
      <motion.path
        d="M19.07 4.93C20.9447 6.8053 21.9977 9.3486 21.9977 12C21.9977 14.6514 20.9447 17.1947 19.07 19.07"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthSound,
          scale: scaleSound,
        }}
      />

      {/* Mute - first diagonal */}
      <motion.path
        d="M16 9L21 14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthMute,
          scale: scaleMute,
        }}
      />

      {/* Mute - second diagonal */}
      <motion.path
        d="M21 9L16 14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          pathLength: pathLengthMute,
          scale: scaleMute,
        }}
      />
    </motion.svg>
  );
}
