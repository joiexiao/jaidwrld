/**
 * Heuristic capability check for low-end devices.
 *
 * Used to skip heavy morph/fan animations that crash or stutter on weak GPUs.
 */
export function isLowEndDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const reduceMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (reduceMotion) {
    return true;
  }

  const deviceMemory =
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const hardwareConcurrency = navigator.hardwareConcurrency;

  if (typeof deviceMemory === "number" && deviceMemory <= 4) {
    return true;
  }

  if (typeof hardwareConcurrency === "number" && hardwareConcurrency <= 4) {
    return true;
  }

  return false;
}
