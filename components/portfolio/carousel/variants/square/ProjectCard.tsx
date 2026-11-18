"use client";

import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { ViewTransition } from "react";

import Image from "next/image";
import { motion } from "framer-motion";
import type { Project } from "@/types/project";
import { useMagnetic } from "@/hooks/use-magnetic";
import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";
import { COVER_TRANSITION_SHARE } from "@/components/portfolio/carousel/shared/transition";
import { isLowEndDevice } from "@/lib/device-capability";
import {
  isPausedRestoreActive,
  restoreVideoState,
  shouldStartPaused,
} from "@/lib/video-playback";

type PortfolioCardProps = {
  project: Project;
  className?: string;
  magnetStrength?: number;
  maxOffset?: number;
  magnetScale?: number;
  tilt?: number;
  expanded?: boolean;
  closing?: boolean;
  /** Morph collapse dari project: mulai dari radius expanded. */
  morphClose?: boolean;
  enableLayoutId?: boolean;
  onActivate?: () => void;
  /** Dipanggil setelah animasi collapse selesai. */
  onCollapseComplete?: () => void;
  onPrefetch?: () => void;
  previewFan?: boolean;
  /** False = video ditahan (mis. selama intro Home). */
  playbackEnabled?: boolean;
  showMeta?: boolean;
  showBackCards?: boolean;
  /** Override the fluid card width (CSS length). Defaults to the global token. */
  cardWidth?: string;
};

/** Konfigurasi kipas per-depth (index 0 = layer paling dekat front card). */
const FAN_LAYERS = [
  // Card 2
  { rotate: 3, scale: 0.97, hoverRotate: 12, hoverScale: 0.95 },

  // Card 3
  { rotate: -6, scale: 0.94, hoverRotate: -24, hoverScale: 0.91 },

  // Card 4
  { rotate: -3, scale: 0.97, hoverRotate: -12, hoverScale: 0.95 },

  // Card 5
  { rotate: -12, scale: 0.88, hoverRotate: -44, hoverScale: 0.85 },

  // Card 6
  { rotate: 15, scale: 0.85, hoverRotate: 54, hoverScale: 0.82 },
];

/** Fluid card sizing: square-ish aspect driven by the carousel height. */
export const CARD_SIZE = "aspect-[36/37] w-[var(--project-card-width)]";

export const FEATURE_MEDIA_ASPECT = "aspect-square";

export const GHOST_CARD_SHOW_META = true;

/** `sizes` untuk next/image — sinkron dengan lebar card fluid. */
const IMAGE_SIZES =
  "(min-width: 1280px) 416px, (min-width: 768px) 384px, 320px";

const FAN_CLOSE_DURATION = 0.22;
const FAN_HOVER_DURATION = 0.8;

export default function PortfolioCard({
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
  showBackCards = true,
  cardWidth,
}: PortfolioCardProps) {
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

  // Video refs untuk pause/resume kontrol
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
    !isLowEndDevice() &&
    showBackCards &&
    (hovered || previewFan) &&
    !collapsed;

  // Restore posisi SEBELUM paint. currentTime boleh diset walau metadata belum
  // ada; browser menyimpannya sebagai default playback start position, jadi
  // snapshot morph tidak pernah menangkap frame 0.
  useLayoutEffect(() => {
    if (!isPausedRestoreActive()) return;

    if (cover?.type === "video" && coverVideoRef.current) {
      restoreVideoState(coverVideoRef.current, project.slug, cover.src);
    }

    project.videos?.forEach((src, index) => {
      // Index 0 adalah cover; back layer dimulai dari media kedua.
      if (index === 0) return;

      const video = backVideoRefs.current.get(`${index - 1}-${src}`);

      if (video) restoreVideoState(video, project.slug, src);
    });
  }, [project.slug, project.videos, cover?.src, cover?.type]);

  // Pause video saat transition start (expanded atau closing).
  // useLayoutEffect agar pause terjadi sebelum snapshot View Transition.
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

  // Collapse dari project: pause sebelum snapshot, lalu lanjutkan dari frame
  // restore setelah morph card selesai. Tidak ada cek live isPausedRestoreActive
  // di sini karena sesi sudah ditutup oleh restore terakhir sebelum morph usai.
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

  // Tampilkan kembali back layers ketika card kembali ke kondisi normal.
  useEffect(() => {
    if (!collapsed) {
      setBackLayersHidden(false);
    }
  }, [collapsed]);

  // Tidak ada back layer yang perlu dianimasikan pada card dengan satu media.
  // Laporkan selesai langsung agar pemanggil lama tidak menunggu fallback.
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
      data-project-media
      aria-label={`Buka project ${project.name}`}
      style={{
        transform: fanOpen ? "translateY(-3px) scale(1.01)" : "none",
      }}
      className={`relative z-10 block cursor-pointer ${CARD_SIZE} origin-bottom overflow-hidden rounded-[var(--card-radius)] text-left ${project.theme} ${morphClose ? "project-morph-flat-radius" : ""}`}
    >
      {cover?.type === "video" ? (
        <video
          ref={coverVideoRef}
          src={cover.src}
          autoPlay={
            playbackEnabled && !shouldStartPaused(project.slug, cover.src)
          }
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={`${project.name} video preview`}
          onLoadedMetadata={(event) =>
            restoreVideoState(event.currentTarget, project.slug, cover.src)
          }
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : cover?.type === "image" ? (
        <Image
          src={cover.src}
          alt={project.name}
          fill
          sizes={IMAGE_SIZES}
          priority
          className="object-cover"
        />
      ) : null}

      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 [container-type:inline-size] p-[clamp(1rem,6cqw,1.6rem)]">
        <h2 className="text-[length:clamp(1rem,5.5cqw,1.35rem)] font-medium tracking-[-0.04em] text-white">
          {project.name}
        </h2>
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
        willChange: isLowEndDevice() ? "auto" : "transform",
        ...(cardWidth
          ? ({ "--project-card-width": cardWidth } as CSSProperties)
          : {}),
      }}
      className={`relative flex w-full items-center justify-center ${className}`}
    >
      {/* Back layers: tetap terlihat selama animasi collapse berjalan. */}
      {fanOpen &&
        backLayers.map(({ src, type }, index) => {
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
            className={`pointer-events-none absolute ${CARD_SIZE} origin-bottom overflow-hidden rounded-[var(--card-radius)] ${project.theme}`}
          >
            {type === "video" ? (
              <video
                ref={(el) => {
                  if (el) {
                    backVideoRefs.current.set(`${index}-${src}`, el);
                  }
                }}
                src={src}
                autoPlay={playbackEnabled && !shouldStartPaused(project.slug, src)}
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
                sizes={IMAGE_SIZES}
                className="object-cover"
              />
            )}

            <div className="absolute inset-[8%] rounded-[26px]" />
            <div className="absolute inset-x-0 bottom-0 h-[35%] bg-gradient-to-t from-black/[0.08] to-transparent" />
          </motion.div>
        );
      })}

      {/*
        Shared front card: carousel ⇄ first project gallery card.
        Kedua halaman menggunakan name dan share mapping yang sama.
      */}
      {enableLayoutId ? (
        <ViewTransition
          name={`project-cover-${project.slug}`}
          default="none"
          share={COVER_TRANSITION_SHARE}
        >
          {frontCard}
        </ViewTransition>
      ) : (
        frontCard
      )}
    </div>
  );
}
