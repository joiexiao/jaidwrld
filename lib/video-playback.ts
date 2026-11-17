/**
 * video-playback.ts — state video lintas route.
 *
 * Saat user kembali dari project detail ke Home, elemen <video> di-unmount lalu
 * dipasang ulang. Browser akan memulai ulang video dari detik 0. Modul ini
 * menyimpan posisi + status pause sesaat sebelum navigasi, lalu dipakai saat
 * card Home mount supaya video tetap diam di frame terakhir (bukan restart).
 *
 * State hanya disimpan di memory: cukup untuk SPA navigation dan otomatis
 * hilang saat full reload.
 */

export type VideoPlaybackState = {
  time: number;
  paused: boolean;
  savedAt: number;
};

const TTL_MS = 120_000;
const RESTORE_WINDOW_MS = 3_000;

const states = new Map<string, VideoPlaybackState>();
let restoreUntil = 0;

function normalizeSrc(src: string): string {
  if (!src) return "";

  try {
    return new URL(src, window.location.href).pathname;
  } catch {
    return src;
  }
}

function keyOf(projectSlug: string, src: string): string {
  return `${projectSlug}::${normalizeSrc(src)}`;
}

/** Tandai bahwa navigasi berikutnya adalah back dari project detail. */
export function markPausedRestore(): void {
  restoreUntil = Date.now() + RESTORE_WINDOW_MS;
}

/** Hilangkan sesi restore (dipakai saat membuka project baru dari Home). */
export function clearPausedRestore(): void {
  restoreUntil = 0;
  states.clear();
}

export function isPausedRestoreActive(): boolean {
  return Date.now() < restoreUntil;
}

/** Simpan posisi semua video di dalam root sebelum route di-unmount. */
export function captureVideoState(
  root: ParentNode | null,
  projectSlug: string,
): void {
  if (!root || typeof window === "undefined") return;

  root.querySelectorAll("video").forEach((video) => {
    const src = normalizeSrc(video.currentSrc || video.getAttribute("src") || "");

    if (!src) return;

    states.set(keyOf(projectSlug, src), {
      time: video.currentTime,
      paused: video.paused,
      savedAt: Date.now(),
    });
  });

  const now = Date.now();
  states.forEach((state, key) => {
    if (now - state.savedAt > TTL_MS) states.delete(key);
  });
}

export function getVideoState(
  projectSlug: string,
  src: string,
): VideoPlaybackState | undefined {
  const state = states.get(keyOf(projectSlug, src));

  if (!state || Date.now() - state.savedAt > TTL_MS) return undefined;

  return state;
}

/** Dipakai JSX supaya tidak ada frame yang sempat autoplay sebelum restore. */
export function shouldStartPaused(projectSlug: string, src: string): boolean {
  if (typeof window === "undefined") return false;

  return (
    isPausedRestoreActive() && Boolean(getVideoState(projectSlug, src)?.paused)
  );
}

/** Restore posisi + status pause setelah metadata video tersedia. */
export function restoreVideoState(
  video: HTMLVideoElement,
  projectSlug: string,
  src: string,
): void {
  if (!isPausedRestoreActive()) return;

  const state = getVideoState(projectSlug, src);

  if (!state?.paused) return;

  video.pause();

  if (Number.isFinite(state.time) && state.time > 0) {
    try {
      video.currentTime = state.time;
    } catch {
      // Beberapa codec menolak seek sebelum metadata benar-benar siap.
    }
  }
}
