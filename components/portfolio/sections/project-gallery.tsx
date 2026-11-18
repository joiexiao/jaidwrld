"use client";

import {
  ViewTransition,
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import Image from "next/image";
import { motion } from "framer-motion";
import { gsap } from "gsap";

import type { Project } from "@/types/project";
import { waitForProjectCoverMorph } from "@/components/portfolio/project-morph";
import { COVER_TRANSITION_SHARE } from "@/components/portfolio/carousel/shared/transition";
import { FEATURE_MEDIA_ASPECT } from "@/components/portfolio/carousel";
import { COMPOSITION_QUERY } from "@/lib/responsive";
import { playSound } from "@/lib/sound";
import {
  captureVideoState,
  restoreForwardHandoff,
  shouldStartPaused,
} from "@/lib/video-playback";

export type ProjectGalleryHandle = {
  scrollToFirstCard(options?: { smooth?: boolean }): Promise<void>;
  animateExtraCardsOut(): Promise<void>;
  animateExtraCardsIn(): Promise<void>;
  cancelScroll: () => void;
  /** Pause video lalu kembalikan key state yang berhasil disimpan. */
  pauseVideos: () => string[];
};

type ProjectGalleryProps = {
  project: Project;
  view: "gallery" | "detail";
  /** True saat route ini masuk lewat morph project-open. */
  morphOpen?: boolean;
  onToggleView: () => void;
};

const TOP_OFFSET = 32;
const GALLERY_ENTER_DURATION = 0.4; // 400ms (fade + slide up)
const GALLERY_EXIT_DURATION = 0.227; // tetap cepat untuk collapse

const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
  "Spacebar",
]);

const ProjectGallery = forwardRef<ProjectGalleryHandle, ProjectGalleryProps>(
  function ProjectGallery(
    { project, view, morphOpen = false, onToggleView },
    ref,
  ) {
    const galleryRef = useRef<HTMLUListElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const detailRef = useRef<HTMLDivElement>(null);

    const cancelScrollRef = useRef<(() => void) | null>(null);
    const galleryEntranceTweenRef = useRef<gsap.core.Tween | null>(null);
    const extraExitTweenRef = useRef<gsap.core.Tween | null>(null);
    const extraExitResolveRef = useRef<(() => void) | null>(null);

    // Entrance extra cards hanya sekali per route, bukan setiap toggle
    // Gallery ⇄ Detail. Tanpa guard ini, kembali dari Detail membuat extra
    // cards tersembunyi lagi dan menunggu delay entrance.
    const hasPlayedEntranceRef = useRef(false);

    useImperativeHandle(ref, () => {
      const cancelScroll = () => {
        cancelScrollRef.current?.();
        cancelScrollRef.current = null;
      };

      const pauseVideos = () => {
        // Pause DULU, baru capture, supaya currentTime tidak sempat bergerak
        // antara pause dan pembacaan state.
        contentRef.current?.querySelectorAll("video").forEach((video) => {
          video.pause();
        });

        return captureVideoState(contentRef.current, project.slug);
      };

      function animateExtraCardsIn(): Promise<void> {
        const gallery = galleryRef.current;
        const extraCards = gallery?.querySelectorAll<HTMLElement>(
          "[data-gallery-extra]",
        );

        if (!extraCards || extraCards.length === 0) {
          return Promise.resolve();
        }

        // Sudah pernah masuk di route ini: jangan reset & animasi ulang
        // hanya karena toggle Gallery ⇄ Detail.
        if (hasPlayedEntranceRef.current) {
          return Promise.resolve();
        }

        // Hentikan entrance lama jika ada
        galleryEntranceTweenRef.current?.kill();
        galleryEntranceTweenRef.current = null;

        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;

        if (reduceMotion) {
          gsap.set(extraCards, {
            autoAlpha: 1,
            y: 0,
            clearProps: "transform,opacity,visibility",
          });
          hasPlayedEntranceRef.current = true;
          return Promise.resolve();
        }

        // Reset state untuk entrance
        gsap.set(extraCards, {
          autoAlpha: 0,
          y: 48,
        });

        hasPlayedEntranceRef.current = true;

        return new Promise<void>((resolve) => {
          galleryEntranceTweenRef.current = gsap.to(extraCards, {
            autoAlpha: 1,
            y: 0,
            duration: GALLERY_ENTER_DURATION,
            delay: 0,
            stagger: 0,
            ease: "power3.out",
            clearProps: "transform,opacity,visibility",
            onComplete: resolve,
            onInterrupt: resolve,
          });
        });
      }

      function animateExtraCardsOut(): Promise<void> {
        const gallery = galleryRef.current;
        const extraCards = gallery?.querySelectorAll<HTMLElement>(
          "[data-gallery-extra]",
        );

        if (!extraCards || extraCards.length === 0) {
          return Promise.resolve();
        }

        // Jika entrance masih berjalan/menunggu delay, hentikan sebelum exit.
        galleryEntranceTweenRef.current?.kill();
        galleryEntranceTweenRef.current = null;

        // Jika extra cards belum terlihat (misalnya Back ditekan saat delay
        // entrance 1 detik), tidak perlu menunggu exit yang tidak akan terlihat.
        const hasVisibleCard = Array.from(extraCards).some((card) => {
          const opacity = Number(gsap.getProperty(card, "opacity"));
          return (
            window.getComputedStyle(card).visibility !== "hidden" &&
            opacity > 0.02
          );
        });

        if (!hasVisibleCard) {
          gsap.set(extraCards, {
            autoAlpha: 0,
            y: 56,
          });
          return Promise.resolve();
        }

        // Amankan pemanggilan berulang tanpa meninggalkan Promise sebelumnya.
        extraExitTweenRef.current?.kill();
        extraExitResolveRef.current?.();
        extraExitResolveRef.current = null;

        return new Promise<void>((resolve) => {
          let settled = false;

          const finish = () => {
            if (settled) return;
            settled = true;

            extraExitTweenRef.current = null;
            extraExitResolveRef.current = null;
            resolve();
          };

          extraExitResolveRef.current = finish;

          extraExitTweenRef.current = gsap.to(extraCards, {
            autoAlpha: 0,
            y: 56,
            duration: GALLERY_EXIT_DURATION,
            stagger: 0,
            ease: "power2.in",
            overwrite: "auto",
            onComplete: finish,
            onInterrupt: finish,
          });
        });
      }

      function scrollToFirstCard(options?: {
        smooth?: boolean;
      }): Promise<void> {
        // Hentikan tween sebelumnya sebelum membuat tween baru.
        cancelScroll();

        return new Promise<void>((resolve) => {
          const root = contentRef.current;

          if (!root) {
            resolve();
            return;
          }

          const firstCard =
            root.querySelector<HTMLElement>("[data-gallery-item]") ??
            root.querySelector<HTMLElement>("[data-detail-item]");

          if (!firstCard) {
            resolve();
            return;
          }

          const isDesktop = window.matchMedia(COMPOSITION_QUERY).matches;

          const scroller: HTMLElement | null = isDesktop
            ? root.closest<HTMLElement>(".project-gallery-scroll")
            : null;

          const reduceMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;

          const smooth = options?.smooth !== false && !reduceMotion;

          const getPosition = () =>
            scroller ? scroller.scrollTop : window.scrollY;

          const getMaxScroll = () =>
            scroller
              ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
              : Math.max(
                  0,
                  document.documentElement.scrollHeight - window.innerHeight,
                );

          const getTarget = () => {
            const rect = firstCard.getBoundingClientRect();

            const rawTarget = scroller
              ? scroller.scrollTop +
                rect.top -
                scroller.getBoundingClientRect().top -
                scroller.clientTop -
                TOP_OFFSET
              : window.scrollY + rect.top - window.innerHeight;

            return Math.max(0, Math.min(getMaxScroll(), rawTarget));
          };

          const setPosition = (position: number) => {
            if (scroller) {
              scroller.scrollTop = position;
            } else {
              window.scrollTo({
                top: position,
                left: 0,
                behavior: "auto",
              });
            }
          };

          /**
           * Kunci input manual selama auto-scroll.
           * Ini mencegah wheel/touch/key scrolling berebut dengan GSAP.
           */
          const lockUserScroll = () => {
            const scrollStyleElement = scroller ?? document.documentElement;
            const previousScrollBehavior =
              scrollStyleElement.style.scrollBehavior;

            scrollStyleElement.style.scrollBehavior = "auto";

            const preventScroll = (event: Event) => {
              if (event.cancelable) event.preventDefault();
            };

            const handleKeyDown = (event: KeyboardEvent) => {
              if (!SCROLL_KEYS.has(event.key)) return;

              const target = event.target;

              // Tetap izinkan interaksi normal pada field input.
              if (
                target instanceof HTMLElement &&
                (target.isContentEditable ||
                  target.matches(
                    "input, textarea, select, [contenteditable='true']",
                  ))
              ) {
                return;
              }

              event.preventDefault();
            };

            window.addEventListener("wheel", preventScroll, {
              capture: true,
              passive: false,
            });

            window.addEventListener("touchmove", preventScroll, {
              capture: true,
              passive: false,
            });

            window.addEventListener("keydown", handleKeyDown, true);

            let released = false;

            return () => {
              if (released) return;
              released = true;

              window.removeEventListener("wheel", preventScroll, true);
              window.removeEventListener("touchmove", preventScroll, true);
              window.removeEventListener("keydown", handleKeyDown, true);

              scrollStyleElement.style.scrollBehavior = previousScrollBehavior;
            };
          };

          if (!smooth) {
            setPosition(getTarget());
            resolve();
            return;
          }

          // Ambil alih scroll sebelum menghitung target.
          const releaseScrollLock = lockUserScroll();
          const start = getPosition();
          const target = getTarget();

          if (Math.abs(start - target) <= 2) {
            setPosition(target);
            releaseScrollLock();
            resolve();
            return;
          }

          const scrollObj = { y: start };
          let settled = false;

          const finish = () => {
            if (settled) return;
            settled = true;
            releaseScrollLock();

            if (cancelScrollRef.current === cancel) {
              cancelScrollRef.current = null;
            }

            resolve();
          };

          const cancel = () => {
            gsap.killTweensOf(scrollObj);
            finish();
          };

          cancelScrollRef.current = cancel;

          gsap.to(scrollObj, {
            y: target,
            duration: 0.5,
            ease: "power2.inOut",
            overwrite: "auto",
            onUpdate: () => setPosition(scrollObj.y),
            onComplete: finish,
          });
        });
      }

      return {
        scrollToFirstCard,
        animateExtraCardsOut,
        animateExtraCardsIn,
        cancelScroll,
        pauseVideos,
      };
    }, [project.slug]);

    // Restore posisi forward SEBELUM paint, tanpa menunggu metadata. Setting
    // currentTime pada video yang belum punya metadata disimpan browser sebagai
    // default playback start position, jadi snapshot tidak pernah menangkap
    // frame 0. Sesi ditutup oleh restore terakhir, bukan oleh timer metadata.
    //
    // `view` ikut jadi dependency karena Gallery di-mount ulang saat kembali
    // dari view Detail di tengah proses Back. Tanpa ini video hasil remount
    // mulai dari 0 dan posisi yang tersimpan ikut tertimpa.
    useLayoutEffect(() => {
      contentRef.current?.querySelectorAll("video").forEach((video) => {
        restoreForwardHandoff(
          video,
          project.slug,
          video.currentSrc || video.getAttribute("src") || "",
        );
      });
    }, [project.slug, view]);

    // Video yang sengaja dipasang paused (handoff/restore) harus diputar lagi
    // setelah seek. Tunggu morph selesai supaya frame yang bergerak tidak ikut
    // snapshot. Filter `!autoplay` dipakai supaya video yang metadata-nya telat
    // tetap diputar (play() menunggu data) dan aman saat StrictMode
    // menjalankan effect dua kali.
    useLayoutEffect(() => {
      const root = contentRef.current;
      if (!root) return;

      const held = Array.from(root.querySelectorAll("video")).filter(
        (video) => !video.autoplay,
      );

      if (held.length === 0) return;

      held.forEach((video) => video.pause());

      let cancelled = false;

      void waitForProjectCoverMorph().then(() => {
        if (cancelled) return;

        held.forEach((video) => {
          video.play().catch(() => {});
        });
      });

      return () => {
        cancelled = true;
      };
    }, [project.slug, view]);

    // Saat masuk lewat morph project-open: pause video sebelum paint supaya
    // tidak ikut "bergerak" di dalam snapshot, lalu autoplay setelah morph
    // card benar-benar selesai. Posisi sudah di-seek oleh effect di atas, jadi
    // play() di sini melanjutkan frame yang sama.
    useLayoutEffect(() => {
      if (!morphOpen) {
        return;
      }

      const videos = contentRef.current?.querySelectorAll("video");
      videos?.forEach((video) => {
        video.pause();
      });

      let cancelled = false;

      void waitForProjectCoverMorph().then(() => {
        if (cancelled) return;

        videos?.forEach((video) => {
          video.play().catch(() => {});
        });
      });

      return () => {
        cancelled = true;
      };
    }, [morphOpen]);

    // Detail text entrance animation — dipertahankan seperti sebelumnya.
    useLayoutEffect(() => {
      if (view !== "detail" || !detailRef.current) {
        return;
      }

      const container = detailRef.current;
      const textElements =
        container.querySelectorAll<HTMLElement>("[data-detail-text]");

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      if (reduceMotion) {
        gsap.set(textElements, { clearProps: "all" });
        return;
      }

      const context = gsap.context(() => {
        gsap.fromTo(
          textElements,
          { autoAlpha: 0, y: 24 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform,opacity,visibility",
          },
        );
      }, container);

      return () => context.revert();
    }, [project.slug, view]);

    /*
     * Extra gallery cards awalnya tersembunyi, akan dianimasikan masuk
     * oleh animateExtraCardsIn() setelah morph selesai.
     */

    // Project baru = timeline baru, entrance boleh dimainkan lagi.
    useLayoutEffect(() => {
      hasPlayedEntranceRef.current = false;
    }, [project.slug]);

    useLayoutEffect(() => {
      if (view !== "gallery" || !galleryRef.current) {
        return;
      }

      // Entrance sudah pernah dimainkan di route ini: jangan sembunyikan lagi
      // saat kembali dari Detail, cukup tampilkan langsung.
      if (hasPlayedEntranceRef.current) {
        return;
      }

      const gallery = galleryRef.current;
      const extraCards = gallery.querySelectorAll<HTMLElement>(
        "[data-gallery-extra]",
      );

      if (extraCards.length === 0) return;

      // Set initial hidden state - akan di-animate oleh animateExtraCardsIn()
      gsap.set(extraCards, {
        autoAlpha: 0,
        y: 48,
      });

      return () => {
        gsap.set(extraCards, {
          clearProps: "transform,opacity,visibility",
        });
      };
    }, [project.slug, view]);

    // Bersihkan tween saat component unmount.
    useLayoutEffect(() => {
      return () => {
        cancelScrollRef.current?.();
        cancelScrollRef.current = null;

        galleryEntranceTweenRef.current?.kill();
        galleryEntranceTweenRef.current = null;

        extraExitTweenRef.current?.kill();
        extraExitTweenRef.current = null;
        extraExitResolveRef.current?.();
        extraExitResolveRef.current = null;
      };
    }, []);

    const detailSections = [
      { title: "About project", body: project.about },
      { title: "Challenge", body: project.challenge },
      { title: "Solution", body: project.solution },
      { title: "Result", body: project.result },
    ];

    // Card gallery dan card detail sama-sama memicu toggle view, jadi
    // keduanya memakai sound yang sama dengan tombol Detail/Gallery.
    const handleCardActivate = () => {
      playSound("detailbutton");
      onToggleView();
    };

    const handleCardKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleCardActivate();
      }
    };

    // Harus sama urutannya dengan media di PortfolioCard.
    const galleryMedia = [
      ...(project.videos ?? []).map((src) => ({
        src,
        type: "video" as const,
      })),
      ...(project.images ?? []).map((src) => ({
        src,
        type: "image" as const,
      })),
    ];

    const renderGalleryCard = (
      src: string,
      type: "video" | "image",
      index: number,
      extra = false,
    ) => (
      <motion.li
        key={`${type}-${src}`}
        data-gallery-item
        data-gallery-extra={extra ? "" : undefined}
        data-project-cover={extra ? undefined : ""}
        role="button"
        tabIndex={0}
        aria-label={`Beralih ke detail project ${project.name}`}
        onClick={handleCardActivate}
        onKeyDown={handleCardKeyDown}
        className={`relative ${FEATURE_MEDIA_ASPECT} w-full shrink-0 cursor-pointer overflow-hidden rounded-[var(--card-radius-expanded)]`}
      >
        {type === "video" ? (
          <video
            src={src}
            autoPlay={!shouldStartPaused(project.slug, src)}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={`${project.name} video preview ${index + 1}`}
            onLoadedMetadata={(event) =>
              restoreForwardHandoff(event.currentTarget, project.slug, src)
            }
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <Image
            src={src}
            alt={`${project.name} — gambar ${index + 1}`}
            fill
            sizes="(min-width: 1280px) 40vw, (min-width: 1024px) 45vw, (min-width: 768px) 90vw, 100vw"
             priority={index === 0}
            className="object-cover"
          />
        )}
      </motion.li>
    );

    return (
      <div
        ref={contentRef}
        className="compose:pt-8 compose:pb-8 [container-type:inline-size] flex w-full flex-col gap-[var(--gallery-gap)] pb-24"
      >
        {view === "gallery" ? (
          <ul
            ref={galleryRef}
            className="project-gallery-grid bg-surface compose:pl-6 w-full gap-[var(--gallery-gap)]"
          >
            {/* First card: shared element carousel ⇄ gallery. */}
            {galleryMedia.length > 0 && (
              <ViewTransition
                key={`project-cover-${project.slug}`}
                name={`project-cover-${project.slug}`}
                default="none"
                share={COVER_TRANSITION_SHARE}
              >
                {renderGalleryCard(
                  galleryMedia[0].src,
                  galleryMedia[0].type,
                  0,
                )}
              </ViewTransition>
            )}

            {/* Extra cards: ditandai agar dapat dianimasikan terpisah dari morph. */}
            {galleryMedia
              .slice(1)
              .map(({ src, type }, index) =>
                renderGalleryCard(src, type, index + 1, true),
              )}
          </ul>
        ) : (
          <div
            ref={detailRef}
            className="compose:pl-6 flex w-full flex-col gap-[var(--gallery-gap)]"
          >
            {detailSections.map(({ title, body }) => (
              <article
                key={title}
                data-detail-item
                role="button"
                tabIndex={0}
                aria-label={`Kembali ke gallery ${project.name}`}
                onClick={handleCardActivate}
                onKeyDown={handleCardKeyDown}
                className={`bg-solid text-foreground relative flex ${FEATURE_MEDIA_ASPECT} w-full shrink-0 cursor-pointer flex-col overflow-hidden rounded-[var(--card-radius-expanded)] p-[clamp(1.5rem,3.5vw,2.5rem)] shadow-sm`}
              >
                <h3
                  data-detail-text
                  className="text-foreground/60 compose:text-[clamp(0.9rem,1vw,1.1rem)] text-[length:var(--text-fluid-sm)]"
                >
                  {title}
                </h3>

                <p
                  data-detail-text
                  className="compose:mt-6 compose:text-[clamp(1.2rem,1.5vw,1.6rem)] compose:leading-[1.55] mt-3 text-[length:var(--text-fluid-base)] leading-relaxed"
                >
                  {body}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  },
);

ProjectGallery.displayName = "ProjectGallery";

export default ProjectGallery;
