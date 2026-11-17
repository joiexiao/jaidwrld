"use client";

import Image from "next/image";

import {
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
  videoRef,
  className,
}: CoverMediaProps) {
  const slowNetwork = useSlowNetwork();

  if (type === "video") {
    const startPaused = projectSlug
      ? shouldStartPaused(projectSlug, src)
      : false;

    return (
      <video
        ref={videoRef}
        src={src}
        autoPlay={!startPaused}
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
