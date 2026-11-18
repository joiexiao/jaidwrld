/**
 * Penilaian kapabilitas device secara global.
 *
 * `isLowEndDevice()` tetap dipertahankan sebagai wrapper supaya konsumen lama
 * (morph, kartu, sound, About) tidak perlu dimigrasi sekaligus. Penentu baru
 * adalah `getPerformanceTier()`, yang memberi gradasi low / medium / high.
 */

import { isConstrainedNetwork } from "@/lib/network-capability";

export type PerformanceTier = "low" | "medium" | "high";

export type PerformanceHints = {
  /** Diisi oleh Lanyard setelah WebGL renderer tersedia. */
  webgl?: {
    maxTextureSize: number;
    compileMs: number;
    firstFrameMs: number;
    softwareRenderer: boolean;
  };
  /** Diisi kalau loop animasi mendeteksi frame drop saat runtime. */
  runtimeSlow?: boolean;
};

/** Preferensi aksesibilitas, sengaja dipisah dari kapabilitas hardware. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Skor kapabilitas global. Aman dipanggil saat SSR: selalu `high` supaya output
 * hydration tidak berubah.
 */
export function getPerformanceTier(
  hints: PerformanceHints = {},
): PerformanceTier {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "high";
  }

  let score = 0;

  const deviceMemory = (
    navigator as Navigator & { deviceMemory?: number }
  ).deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const coarsePointer =
    window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const touch = coarsePointer || (navigator.maxTouchPoints ?? 0) > 0;

  // RAM. Chrome Android melaporkan ini; Safari/Firefox tidak.
  if (typeof deviceMemory === "number") {
    if (deviceMemory <= 2) score += 2;
    else if (deviceMemory <= 4) score += 1;
  } else if (touch && typeof cores === "number" && cores <= 6) {
    // Fallback iOS: tidak ada deviceMemory, jadi pakai form factor + core.
    score += 1;
  }

  // Core. Di mobile sinyal ini lebih kuat daripada di desktop.
  if (typeof cores === "number") {
    if (cores <= 2) score += 2;
    else if (cores <= 4) score += touch ? 2 : 1;
  }

  if (isConstrainedNetwork()) {
    score += 1;
  }

  // DPR tinggi di layar sentuh menaikkan biaya fragment shader.
  if (touch && (window.devicePixelRatio || 1) >= 3) {
    score += 1;
  }

  const webgl = hints.webgl;
  if (webgl) {
    if (webgl.maxTextureSize > 0 && webgl.maxTextureSize < 4096) {
      score += 2;
    }

    if (webgl.softwareRenderer) {
      score += 2;
    }

    if (webgl.compileMs > 250) {
      score += 2;
    } else if (webgl.compileMs > 150) {
      score += 1;
    }

    if (webgl.firstFrameMs > 20) {
      score += 1;
    }
  }

  if (hints.runtimeSlow) {
    score += 1;
  }

  if (score >= 3) return "low";
  if (score >= 1) return "medium";
  return "high";
}

/**
 * Wrapper backward-compatible. Reduce-motion sengaja tetap ikut jalur
 * "low-end" supaya perilaku komponen lama tidak berubah bagi pengguna yang
 * meminta animasi dikurangi.
 */
export function isLowEndDevice(): boolean {
  return getPerformanceTier() === "low" || prefersReducedMotion();
}
