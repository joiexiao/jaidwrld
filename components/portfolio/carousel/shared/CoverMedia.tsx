"use client";

import { useLayoutEffect, useRef } from "react";
import Image from "next/image";

import {
  isPausedRestoreActive,
  restoreVideoState,
  shouldStartPaused,
} from "@/lib/video-playback";
import { useSlowNetwork } from "@/hooks/use-slow-network";

type CoverMediaProps = {
  src: string;
  type: "video" | "image";
  alt: string;
  sizes: string;
  priority?: boolean;
  /** Dipakai untuk memulihkan posisi video saat back dari project detail. */
  projectSlug?: string;
  /** False = video ditahan (mis. selama intro Home). */
  playbackEnabled?: boolean;
  videoRef?: (el: HTMLVideoElement | null) => void;
  className?: string;
};

export function CoverMedia({
  src,
  type,
  alt,
  sizes,
  priority = false,
  projectSlug,
  playbackEnabled = true,
  videoRef,
  className,
}: CoverMediaProps) {
  const slowNetwork = useSlowNetwork();
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  // Seek sebelum paint supaya snapshot View Transition tidak menangkap frame 0.
  // currentTime yang diset sebelum metadata disimpan browser sebagai default
  // playback start position.
  useLayoutEffect(() => {
    if (!projectSlug || !videoElRef.current || !isPausedRestoreActive()) return;

    restoreVideoState(videoElRef.current, projectSlug, src);
  }, [projectSlug, src]);

  if (type === "video") {
    const startPaused = projectSlug
      ? shouldStartPaused(projectSlug, src)
      : false;

    return (
      <video
        ref={(el) => {
          videoElRef.current = el;
          videoRef?.(el);
        }}
        src={src}
        autoPlay={playbackEnabled && !startPaused}
        muted
        loop
        playsInline
        preload={
          startPaused || slowNetwork ? "metadata" : priority ? "auto" : "metadata"
        }
        aria-label={alt}
        onLoadedMetadata={(event) => {
          if (projectSlug) {
            restoreVideoState(event.currentTarget, projectSlug, src);
          }
        }}
        className={className}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className}
    />
  );
}
