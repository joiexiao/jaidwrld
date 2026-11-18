/**
 * project-morph.ts — utilitas untuk menunggu animasi shared card morph.
 *
 * Dipakai video controller supaya video tetap pause selama card morph dan
 * autoplay lagi tepat setelah animasi selesai.
 */

import { isLowEndDevice } from "@/lib/device-capability";

const MORPH_FALLBACK_MS = 600;
const MORPH_DETECT_FRAMES = 4;
const MORPH_HARD_TIMEOUT_MS = 700;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function getCoverMorphAnimations(): Animation[] {
  return document.getAnimations().filter((animation) => {
    const effect = animation.effect;

    if (!(effect instanceof KeyframeEffect)) {
      return false;
    }

    const pseudoElement = effect.pseudoElement;

    return (
      typeof pseudoElement === "string" &&
      pseudoElement.startsWith("::view-transition") &&
      pseudoElement.includes("project-cover") &&
      animation.playState !== "finished" &&
      animation.playState !== "idle"
    );
  });
}

/**
 * Menunggu morph card project-cover selesai.
 * Fallback dipakai kalau View Transition tidak berjalan (mis. reduced motion
 * atau snapshot tidak terdeteksi).
 */
export async function waitForProjectCoverMorph(): Promise<void> {
  if (typeof document === "undefined") {
    return;
  }

  // Low-end tidak boleh return langsung: video akan di-resume sebelum morph
  // selesai dan menambah beban di frame yang sama dengan snapshot. Tetap
  // tunggu, tapi dengan deteksi dan batas waktu yang lebih pendek.
  const lowEnd = isLowEndDevice();
  const detectFrames = lowEnd ? 2 : MORPH_DETECT_FRAMES;
  const fallbackMs = lowEnd ? 250 : MORPH_FALLBACK_MS;
  const hardTimeoutMs = lowEnd ? 350 : MORPH_HARD_TIMEOUT_MS;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (reduceMotion) {
    return;
  }

  // Hard timeout so the morph can never hang on low-end / dropped frames.
  const hardTimeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, hardTimeoutMs);
  });

  const run = async (): Promise<void> => {
    // Animasi View Transition baru muncul beberapa frame setelah mount.
    for (let attempt = 0; attempt < detectFrames; attempt += 1) {
      const animations = getCoverMorphAnimations();

      if (animations.length > 0) {
        await Promise.race([
          Promise.all(
            animations.map((animation) =>
              animation.finished.then(
                () => undefined,
                () => undefined,
              ),
            ),
          ),
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, fallbackMs);
          }),
        ]);

        return;
      }

      await nextFrame();
    }
  };

  await Promise.race([run(), hardTimeout]);
}
