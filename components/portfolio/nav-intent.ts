
/**
 * nav-intent.ts — Navigation Intent & Transition Coordinator
 */

import { flushSync } from "react-dom";

export type NavIntent =
  | "about-cold"
  | "home-cold"
  | "home-from-project"
  | "project-open";

export type TransitionStatus =
  | "idle"
  | "preparing"
  | "exiting"
  | "navigating"
  | "entering"
  | "completed"
  | "cancelled";

export interface NavigationContext {
  id: string;
  source: string;
  destination: string;
  intent: NavIntent;
  status: TransitionStatus;
  timestamp: number;
}

type RegisteredExitAnimation = {
  name: string;
  animation: Animation | null;
};

let transitionContext: NavigationContext | null = null;
let transitionVersion = 0;

let currentExitAnimations: RegisteredExitAnimation[] = [];

const phaseListeners = new Set<(phase: AnimationPhase) => void>();

function generateNavigationId(): string {
  return `nav_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function emitPhase(phase: AnimationPhase): void {
  phaseListeners.forEach((callback) => callback(phase));
}

function setContextStatus(status: TransitionStatus): void {
  if (!transitionContext) return;

  transitionContext = {
    ...transitionContext,
    status,
  };
}

// ============================================================================
// Animation cancellation
// ============================================================================

function cancelRegisteredAnimations(): void {
  const animations = currentExitAnimations;

  currentExitAnimations = [];

  animations.forEach(({ animation }) => {
    if (!animation) return;

    try {
      // Menghilangkan juga efek fill: "forwards" dari animasi yang selesai.
      animation.cancel();
    } catch {
      // Abaikan jika animasi memang sudah tidak aktif.
    }
  });
}

function invalidatePreviousTransition(): void {
  transitionVersion += 1;
  cancelRegisteredAnimations();
}

// ============================================================================
// Phase emitter
// ============================================================================

export type AnimationPhase =
  | "idle"
  | "button-exit"
  | "panel-exit"
  | "navigating";

export function subscribeNavAnimation(
  callback: (phase: AnimationPhase) => void,
): () => void {
  phaseListeners.add(callback);

  return () => {
    phaseListeners.delete(callback);
  };
}

export function getNavAnimationPhase(): AnimationPhase {
  if (!transitionContext) return "idle";

  switch (transitionContext.status) {
    case "exiting":
      return "button-exit";

    case "navigating":
      return "navigating";

    default:
      return "idle";
  }
}

// ============================================================================
// Navigation context
// ============================================================================

export function setTransitionContext(ctx: NavigationContext): void {
  invalidatePreviousTransition();

  transitionContext = ctx;

  emitPhase("idle");
}

export function peekTransitionContext(): NavigationContext | null {
  return transitionContext;
}

export function clearTransitionContext(): void {
  invalidatePreviousTransition();

  transitionContext = null;

  emitPhase("idle");
}

function createTransitionContext(
  source: NavigationContext["source"],
  destination: NavigationContext["destination"],
  intent: NavIntent,
): NavigationContext {
  return {
    id: generateNavigationId(),
    source,
    destination,
    intent,
    status: "preparing",
    timestamp: Date.now(),
  };
}

/**
 * Menandai Home -> Project secara sinkron sebelum router.push().
 * Sekaligus membatalkan WAAPI About yang mungkin masih menempel.
 */
export function beginProjectOpenTransition(): void {
  setTransitionContext(
    createTransitionContext("home", "project", "project-open"),
  );
}

// ============================================================================
// Animation registration
// ============================================================================

export interface ExitAnimation {
  name: string;
  run: () => Animation | null | undefined;
}

export function registerExitAnimations(
  animations: ExitAnimation[],
): RegisteredExitAnimation[] {
  cancelRegisteredAnimations();

  currentExitAnimations = animations.map((item) => {
    if (!item || typeof item.run !== "function") {
      console.error(
        "[nav-intent] Invalid animation object:",
        item?.name ?? "unknown",
        item,
      );

      return {
        name: item?.name ?? "unknown",
        animation: null,
      };
    }

    try {
      return {
        name: item.name,
        animation: item.run() ?? null,
      };
    } catch (error) {
      console.error(
        `[nav-intent] Failed to start animation "${item.name}":`,
        error,
      );

      return {
        name: item.name,
        animation: null,
      };
    }
  });

  return currentExitAnimations;
}

/**
 * Menunggu animasi WAAPI dan Promise tambahan.
 *
 * PENTING:
 * Jangan kosongkan currentExitAnimations setelah selesai.
 * Animasi dengan fill: "forwards" masih dapat menempel pada DOM.
 * Simpan referensinya sampai transisi berikutnya membatalkannya.
 */
export async function waitForExitAnimations(
  completionPromises: Promise<unknown>[] = [],
  animations: RegisteredExitAnimation[] = currentExitAnimations,
): Promise<void> {
  setContextStatus("exiting");

  const animationPromises = animations.map(
    async ({ name, animation }) => {
      if (!animation) return;

      try {
        await animation.finished;
      } catch {
        if (process.env.NODE_ENV === "development") {
          console.debug(
            `[nav-intent] Animation "${name}" cancelled.`,
          );
        }
      }
    },
  );

  const additionalPromises = completionPromises.map((promise) =>
    promise.catch((error) => {
      if (process.env.NODE_ENV === "development") {
        console.debug(
          "[nav-intent] Additional exit completion rejected:",
          error,
        );
      }
    }),
  );

  await Promise.all([
    ...animationPromises,
    ...additionalPromises,
  ]);

  // Jangan menghapus registry di sini.
  // Referensi dibutuhkan untuk membatalkan fill effect pada navigasi selanjutnya.
}

// ============================================================================
// Transition coordinator
// ============================================================================

const PANEL_TRANSITION_MS = 720;

export const CAROUSEL_EXIT_DURATION = PANEL_TRANSITION_MS;
export const GHOST_CARD_DURATION = PANEL_TRANSITION_MS;

export const BUTTON_EXIT_DURATION = 320;
export const PANEL_EXIT_DELAY = 30;

// Batas tunggu morph VT saat navigasi lanjutan. Lebih pendek dari 1500ms lama
// karena sekarang hanya morph yang di tunggu (bukan theme toggle).
const MORPH_VT_TIMEOUT_MS = 800;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

async function completeExitTransition(
  onNavigate: () => void,
  transitionId: number,
  animations: RegisteredExitAnimation[],
  options?: {
    emitPanelExit?: boolean;
    completionPromises?: Promise<unknown>[];
  },
): Promise<void> {
  if (transitionId !== transitionVersion) return;

  emitPhase("button-exit");

  if (options?.emitPanelExit) {
    window.setTimeout(() => {
      if (transitionId !== transitionVersion) return;

      emitPhase("panel-exit");
    }, PANEL_EXIT_DELAY);
  } else {
    emitPhase("panel-exit");
  }

  await waitForExitAnimations(
    options?.completionPromises,
    animations,
  );

  if (transitionId !== transitionVersion) return;

  setContextStatus("navigating");
  emitPhase("navigating");

  // Mencegah callback navigasi lama setelah transisi digantikan.
  if (transitionId !== transitionVersion) return;

  // Tunggu HANYA View Transition morph project yang masih berjalan.
  // Filter lama menunggu semua `::view-transition` (termasuk circular reveal
  // theme 500ms), sehingga back bisa tertahan sampai theme selesai.
  const waitForLiveMorphTransition = async () => {
    const anims = document.getAnimations?.();
    if (!anims) return;

    const morphMarkers = ["project-cover", "morph-open", "morph-close"];
    const vts = Array.from(anims).filter((a) => {
      const effect = a.effect;
      if (!(effect instanceof KeyframeEffect)) return false;
      const pseudo = effect.pseudoElement;
      return (
        typeof pseudo === "string" &&
        pseudo.startsWith("::view-transition") &&
        morphMarkers.some((marker) => pseudo.includes(marker))
      );
    });

    if (!vts.length) {
      // Belum ada animasi morph yang terdeteksi. Beri dua frame supaya
      // transisi (jika baru dimulai) sempat terbentuk.
      await nextFrame();
      await nextFrame();
      return;
    }

    const settled = Promise.all(vts.map((vt) => vt.finished.catch(() => {})));
    const timeout = new Promise<void>((resolve) => {
      window.setTimeout(resolve, MORPH_VT_TIMEOUT_MS);
    });
    await Promise.race([settled, timeout]);
  };

  if (transitionId !== transitionVersion) return;

  await waitForLiveMorphTransition();

  if (transitionId !== transitionVersion) return;

  // Flush setState normal-priority dari emitPhase sebelum navigasi,
  // agar commit navigasi murni transition lane (type di-claim oleh React).
  flushSync(() => {});

  if (transitionId !== transitionVersion) return;

  onNavigate();
}

// ============================================================================
// Home -> About
// ============================================================================

export async function orchestrateExitToAbout(
  onNavigate: () => void,
  exitAnimations: ExitAnimation[],
): Promise<void> {
  setTransitionContext(
    createTransitionContext("home", "about", "about-cold"),
  );

  const transitionId = transitionVersion;

  if (prefersReducedMotion()) {
    if (transitionId !== transitionVersion) return;

    setContextStatus("navigating");
    emitPhase("navigating");

    if (transitionId === transitionVersion) {
      onNavigate();
    }

    return;
  }

  const animations = registerExitAnimations(exitAnimations);

  await completeExitTransition(
    onNavigate,
    transitionId,
    animations,
    {
      emitPanelExit: true,
    },
  );
}

// ============================================================================
// About / Project -> Home
// ============================================================================

export async function orchestrateExitToHome(
  onNavigate: () => void,
  exitAnimations: ExitAnimation[],
  completionPromises: Promise<unknown>[] = [],
  source: "about" | "project" = "about",
): Promise<void> {
  setTransitionContext(
    createTransitionContext(
      source,
      "home",
      source === "project"
        ? "home-from-project"
        : "home-cold",
    ),
  );

  const transitionId = transitionVersion;

  if (prefersReducedMotion()) {
    if (transitionId !== transitionVersion) return;

    setContextStatus("navigating");
    emitPhase("navigating");

    if (transitionId === transitionVersion) {
      onNavigate();
    }

    return;
  }

  const animations = registerExitAnimations(exitAnimations);

  await completeExitTransition(
    onNavigate,
    transitionId,
    animations,
    {
      completionPromises,
    },
  );
}

// ============================================================================
// Carousel bounds
// ============================================================================

export type CarouselBounds = {
  top: number;
  left: number;
  width: number;
  height: number;
  centerY: number;
};

let carouselBounds: CarouselBounds | null = null;

export function setCarouselBounds(bounds: CarouselBounds): void {
  carouselBounds = bounds;
}

export function peekCarouselBounds(): CarouselBounds | null {
  return carouselBounds;
}

export function clearCarouselBounds(): void {
  carouselBounds = null;
}

// ============================================================================
// Reset
// ============================================================================

export function resetNavAnimation(): void {
  invalidatePreviousTransition();

  transitionContext = null;

  emitPhase("idle");
}
