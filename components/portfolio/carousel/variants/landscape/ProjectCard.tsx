"use client";

import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type PointerEvent,
} from "react";
import { ViewTransition } from "react";

import Image from "next/image";
import { motion } from "framer-motion";
import type { ProjectCardProps } from "@/components/portfolio/carousel/types";
import { useMagnetic } from "@/hooks/use-magnetic";
import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";
import { isLowEndDevice } from "@/lib/device-capability";
import {
  isPausedRestoreActive,
  restoreVideoState,
  shouldStartPaused,
} from "@/lib/video-playback";
import {
  COVER_TRANSITION_SHARE,
  coverTransitionName,
} from "@/components/portfolio/carousel/shared/transition";
import { CardMeta } from "@/components/portfolio/carousel/shared/CardMeta";
import { CoverMedia } from "@/components/portfolio/carousel/shared/CoverMedia";

/** Konfigurasi kipas per-depth (index 0 = layer paling dekat front card). */
const FAN_LAYERS = [
  { rotate: 3, scale: 0.97, hoverRotate: 12, hoverScale: 0.95 },
  { rotate: -6, scale: 0.94, hoverRotate: -24, hoverScale: 0.91 },
  { rotate: -3, scale: 0.97, hoverRotate: -12, hoverScale: 0.95 },
  { rotate: -12, scale: 0.88, hoverRotate: -44, hoverScale: 0.85 },
  { rotate: 15, scale: 0.85, hoverRotate: 54, hoverScale: 0.82 },
];

export const LANDSCAPE_CARD_SIZE = "aspect-[8/7] w-[clamp(18rem,45vw,25rem)]";

export const SINGLE_CARD_WIDTH = "w-[clamp(18rem,45vw,25rem)]";

export const FEATURE_MEDIA_ASPECT = "aspect-[8/7]";

export const SINGLE_IMAGE_SIZES =
  "(min-width: 1024px) 400px, (min-width: 768px) 345px, 288px";

export const GHOST_CARD_SHOW_META = false;

const FAN_CLOSE_DURATION = 0.22;
const FAN_HOVER_DURATION = 0.8;

export default function ProjectCard({
  project,
  className = "",
  magnetStrength = 0.06,
  maxOffset = 12,
  magnetScale = 1.015,
  tilt = 7,
  expanded = false,
  closing = false,
  morphClose = false,
  enableLayoutId = true,
  onActivate,
  onCollapseComplete,
  onPrefetch,
  previewFan = false,
  playbackEnabled = true,
  showMeta = true,
  showBackCards = true,
}: ProjectCardProps) {
  const images = project.images ?? [];
  const videos = project.videos ?? [];

  const media = [
    ...videos.map((src) => ({ src, type: "video" as const })),
    ...images.map((src) => ({ src, type: "image" as const })),
  ];

  const [cover, ...backMedia] = media;
  const backLayers = showBackCards ? backMedia : [];
  const [hovered, setHovered] = useState(false);
  const [backLayersHidden, setBackLayersHidden] = useState(false);

  const coverVideoRef = useRef<HTMLVideoElement>(null);
  const backVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  // Sesi back dibaca sekali saat mount supaya jalur resume cepat tidak
  // bertarung dengan jalur morphClose.
  const backSessionRef = useRef(isPausedRestoreActive());

  const { ref, handlers } = useMagnetic<HTMLDivElement>({
    magnetStrength,
    maxOffset,
    magnetScale,
    tilt,
    disabled: expanded || closing,
  });

  const collapsed = expanded || closing;
  const fanOpen =
    !isLowEndDevice() && showBackCards && (hovered || previewFan) && !collapsed;

  // Restore posisi SEBELUM paint. Cover di-restore oleh CoverMedia; di sini
  // yang ditangani adalah back layer video milik project yang sama.
  useLayoutEffect(() => {
    if (!isPausedRestoreActive()) return;

    project.videos?.forEach((src, index) => {
      // Index 0 adalah cover; back layer dimulai dari media kedua.
      if (index === 0) return;

      const video = backVideoRefs.current.get(`${index - 1}-${src}`);

      if (video) restoreVideoState(video, project.slug, src);
    });
  }, [project.slug, project.videos]);

  // Pause video saat transition start.
  useLayoutEffect(() => {
    if (collapsed) {
      coverVideoRef.current?.pause();
      backVideoRefs.current.forEach((video) => video.pause());
    }
  }, [collapsed]);

  // Resume video saat kembali ke normal. Saat sesi back dari detail, jalur
  // morphClose yang akan memutar setelah animasi, bukan jalur ini.
  // `playbackEnabled` false dipakai intro Home: video ditahan sampai card
  // benar-benar terlihat.
  useLayoutEffect(() => {
    if (!playbackEnabled) {
      coverVideoRef.current?.pause();
      backVideoRefs.current.forEach((video) => video.pause());
      return;
    }

    if (collapsed || backSessionRef.current) return;

    coverVideoRef.current?.play().catch(() => {});
    backVideoRefs.current.forEach((video) => {
      video.play().catch(() => {});
    });
  }, [collapsed, playbackEnabled]);

  // Collapse: pause sebelum snapshot, lalu lanjutkan dari frame restore setelah
  // morph selesai. Tidak ada cek live isPausedRestoreActive di sini karena sesi
  // sudah ditutup oleh restore terakhir sebelum morph selesai.
  useLayoutEffect(() => {
    if (!morphClose) {
      return;
    }

    coverVideoRef.current?.pause();
    backVideoRefs.current.forEach((video) => video.pause());

    void waitForProjectCoverMorph().then(() => {
      coverVideoRef.current?.play().catch(() => {});
      backVideoRefs.current.forEach((video) => {
        video.play().catch(() => {});
      });
    });
  }, [morphClose]);

  // Tampilkan kembali back layers ketika normal.
  useEffect(() => {
    if (!collapsed) {
      setBackLayersHidden(false);
    }
  }, [collapsed]);

  // Laporkan selesai setelah back layer terakhir collapse.
  useEffect(() => {
    if (closing && backLayers.length === 0) {
      onCollapseComplete?.();
    }
  }, [closing, backLayers.length, onCollapseComplete]);

  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") setHovered(true);
    onPrefetch?.();
    handlers.onPointerEnter(event);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    setHovered(false);
    handlers.onPointerLeave(event);
  };

  const frontCard = (
    <motion.button
      type="button"
      onClick={onActivate}
      onPointerDown={onPrefetch}
      onFocus={onPrefetch}
      aria-label={`Buka project ${project.name}`}
      style={{
        transform: fanOpen ? "translateY(-3px) scale(1.01)" : "none",
      }}
      className={`relative z-10 block cursor-pointer ${LANDSCAPE_CARD_SIZE} origin-bottom overflow-hidden rounded-[var(--card-radius)] text-left ${project.theme} ${
        morphClose ? "project-morph-flat-radius" : ""
      }`}
    >
      <div className="relative aspect-[3/2] w-full">
        {cover ? (
          <CoverMedia
            src={cover.src}
            type={cover.type}
            alt={project.name}
            sizes={SINGLE_IMAGE_SIZES}
            priority
            projectSlug={project.slug}
            playbackEnabled={playbackEnabled}
            videoRef={(el) => {
              coverVideoRef.current = el;
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
      </div>
    </motion.button>
  );

  return (
    <div
      ref={ref}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlers.onPointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlers.onPointerDown}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      style={{
        transformOrigin: "center center",
        willChange: "transform",
      }}
      className={`relative flex w-full flex-col items-center ${className}`}
    >
      <div className="relative flex w-full items-center justify-center">
        {/* Back layers */}
        {backLayers.map(({ src, type }, index) => {
          const fan = FAN_LAYERS[Math.min(index, FAN_LAYERS.length - 1)];

          const rotate = collapsed ? 0 : fanOpen ? fan.hoverRotate : fan.rotate;
          const scale = collapsed ? 1 : fanOpen ? fan.hoverScale : fan.scale;

          return (
            <motion.div
              key={`${type}-${src}`}
              aria-hidden="true"
              animate={{
                rotate,
                scale,
                borderRadius: "var(--card-radius)",
              }}
              transition={{
                duration: collapsed ? FAN_CLOSE_DURATION : FAN_HOVER_DURATION,
                ease: [0.16, 1, 0.3, 1],
              }}
              onAnimationComplete={() => {
                if (
                  collapsed &&
                  index === backLayers.length - 1 &&
                  !backLayersHidden
                ) {
                  setBackLayersHidden(true);
                  onCollapseComplete?.();
                }
              }}
              style={{
                zIndex: 9 - index,
                visibility: backLayersHidden ? "hidden" : "visible",
              }}
              className={`pointer-events-none absolute ${LANDSCAPE_CARD_SIZE} origin-bottom overflow-hidden rounded-[var(--card-radius)] ${project.theme} ${
                morphClose ? "project-morph-flat-radius" : ""
              }`}
            >
              <div className="relative aspect-[3/2] w-full">
                {type === "video" ? (
                  <video
                    ref={(el) => {
                      if (el) {
                        backVideoRefs.current.set(`${index}-${src}`, el);
                      }
                    }}
                    src={src}
                    autoPlay={
                      playbackEnabled && !shouldStartPaused(project.slug, src)
                    }
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(event) =>
                      restoreVideoState(event.currentTarget, project.slug, src)
                    }
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <Image
                    src={src}
                    alt=""
                    fill
                    sizes={SINGLE_IMAGE_SIZES}
                    className="object-cover"
                  />
                )}
              </div>

              <div className="absolute inset-[8%] rounded-[26px]" />
              <div className="absolute inset-x-0 bottom-0 h-[35%] bg-gradient-to-t from-black/[0.08] to-transparent" />
            </motion.div>
          );
        })}

        {/* Front media surface (shared morph) */}
        {enableLayoutId && cover ? (
          <ViewTransition
            name={coverTransitionName(project.slug)}
            share={COVER_TRANSITION_SHARE}
            default="none"
          >
            <div data-project-media>{frontCard}</div>
          </ViewTransition>
        ) : (
          <div data-project-media>{frontCard}</div>
        )}
      </div>

      {showMeta && <CardMeta project={project} />}
    </div>
  );
}
