"use client";

import { useEffect, useRef } from "react";
import ProjectCard from "./ProjectCard";
import { useCarouselNavigation } from "@/components/portfolio/carousel/shared/use-carousel-navigation";
import type { ProjectCarouselProps } from "@/components/portfolio/carousel/types";

const CARD_SPACING = 180;
const IDLE_SCALE = 0.68;
const SHOW_BACK_CARDS = true;

export default function ProjectCarousel({
  projects,
  activeIndex,
  onActiveIndexChange,
  closing = false,
  morphClose = false,
  onOpen,
  onCollapseComplete,
  onPrefetch,
  onInteract,
  previewFan = false,
  playbackEnabled = true,
  enableLayoutId = true,
  enableWheel = true,
  className = "",
}: ProjectCarouselProps) {
  const activeIndexRef = useRef(activeIndex);

  useCarouselNavigation({
    activeIndex,
    projectCount: projects.length,
    onActiveIndexChange,
    enableWheel,
    closing,
    onInteract,
  });

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  const projectCount = projects.length;

  if (projectCount === 0) {
    return null;
  }

  return (
    <div
      className={`[container-type:inline-size] relative h-[var(--carousel-height)] w-full overflow-visible ${className}`}
      onPointerDown={onInteract}
      style={{
        perspective: "1200px",
        overflow: "visible",
        isolation: "isolate",
        touchAction: "none",
        pointerEvents: closing ? "none" : "auto",
      }}
    >
      {projects.map((project, index) => {
        let distance = index - activeIndex;

        if (distance > projectCount / 2) {
          distance -= projectCount;
        } else if (distance < -projectCount / 2) {
          distance += projectCount;
        }

        const isActive = distance === 0;
        const isVisible = isActive;

        const offsetY = distance * CARD_SPACING;
        const scale = isActive ? 1 : IDLE_SCALE;
        const opacity = isActive ? 1 : 0;
        const blur = 0;
        const rotateX = isActive ? 0 : distance * 5;

        return (
          <div
            key={project.slug}
            data-active={isActive ? "" : undefined}
            aria-hidden={!isActive}
            style={{
              position: "absolute",
              top: "50%",
              left: 0,
              width: "100%",
              zIndex: isActive
                ? projectCount + 1
                : projectCount - Math.abs(distance),
              opacity,
              visibility: isVisible ? "visible" : "hidden",
              pointerEvents:
                isActive && !closing && !morphClose ? "auto" : "none",
              transform: `
                translate3d(0, calc(-50% + ${offsetY}px), 0)
                scale(${scale})
                rotateX(${rotateX}deg)
              `,
              filter: `blur(${blur}px)`,
              transformOrigin: "center center",
              backfaceVisibility: "hidden",
              transition: [
                "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)",
                "opacity 500ms ease",
                "filter 500ms ease",
              ].join(", "),
              willChange: "transform, opacity, filter",
            }}
          >
            <ProjectCard
              project={project}
              closing={isActive && closing}
              morphClose={isActive && morphClose}
              enableLayoutId={enableLayoutId}
              onActivate={isActive ? onOpen : undefined}
              onCollapseComplete={isActive ? onCollapseComplete : undefined}
              onPrefetch={isActive ? onPrefetch : undefined}
              previewFan={isActive && previewFan}
              playbackEnabled={playbackEnabled}
              showBackCards={SHOW_BACK_CARDS}
              className={className}
            />
          </div>
        );
      })}
    </div>
  );
}
