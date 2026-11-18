/**
 * video-playback.ts — state video lintas route.
 *
 * Saat user berpindah antara Home dan project detail, elemen <video> di-unmount
 * lalu dipasang ulang. Browser akan memulai ulang video dari detik 0. Modul ini
 * menyimpan posisi video sesaat sebelum navigasi, lalu memakainya saat elemen
 * baru mount supaya video lanjut dari frame terakhir (bukan restart).
 *
 * Ada dua sesi:
 * - forward (Home -> project, atau Detail -> Gallery): tahan autoplay lalu seek;
 *   yang memutar adalah effect gallery setelah morph selesai.
 * - back (project -> Home): tahan autoplay, lalu putar setelah morph.
 *
 * Sesi ditutup ketika semua video yang di-capture sudah benar-benar di-restore,
 * bukan ketika metadata selesai load. Ini penting untuk koneksi lambat: metadata
 * bisa datang jauh setelah timer apa pun, dan seek tetap harus terjadi.
 *
 * State hanya disimpan di memory: cukup untuk SPA navigation dan otomatis
 * hilang saat full reload.
 */

export type VideoPlaybackState = {
  time: number;
  paused: boolean;
  savedAt: number;
};

/**
 * Umur state. Bukan pengaman sesi (itu tugas restoreExpected), tapi supaya
 * state project lama tidak menumpuk. Dibuat panjang karena user bisa membaca
 * view Detail lebih dari dua menit lalu menekan Back; posisi harus tetap ada.
 */
const TTL_MS = 10 * 60_000;
/**
 * Hard upper bound, bukan penentu utama. Urutan back bisa lama di low-end
 * (scroll + exit animasi + morph + metadata lambat). `restorePending` dan
 * `restoreExpected` yang jadi sumber kebenaran; timer ini hanya pengaman kalau
 * video tidak pernah mount sama sekali.
 */
const RESTORE_WINDOW_MS = 30_000;
/** Sesi forward memakai window yang sama dengan sesi back. */
const HANDOFF_WINDOW_MS = 30_000;

const states = new Map<string, VideoPlaybackState>();
let restorePending = false;
let restoreUntil = 0;
let restoreExpected = new Set<string>();
let handoffPending = false;
let handoffUntil = 0;
let handoffExpected = new Set<string>();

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

/**
 * Set currentTime boleh dilakukan sebelum metadata tersedia. Browser menyimpan
 * nilai ini sebagai default playback start position, jadi tidak ada frame 0
 * yang sempat ter-render saat View Transition mengambil snapshot.
 */
function seekVideo(video: HTMLVideoElement, time: number): boolean {
  if (!Number.isFinite(time) || time <= 0) return true;

  try {
    video.currentTime = time;
    return true;
  } catch {
    // Beberapa codec menolak seek sebelum metadata benar-benar siap. Jangan
    // tutup sesi supaya onLoadedMetadata masih bisa mencoba lagi.
    return false;
  }
}

function noteRestored(
  key: string,
  expected: Set<string>,
  finishSession: () => void,
): void {
  expected.delete(key);

  if (expected.size === 0) {
    window.setTimeout(finishSession, 0);
  }
}

/** Tandai sesi back beserta video yang wajib di-restore. */
export function markPausedRestore(keys: string[] = []): void {
  restorePending = true;
  restoreUntil = Date.now() + RESTORE_WINDOW_MS;
  restoreExpected = new Set(keys);
}

/** Hilangkan sesi restore dan seluruh state (dipakai saat buka project baru). */
export function clearPausedRestore(): void {
  restorePending = false;
  restoreUntil = 0;
  restoreExpected.clear();
  states.clear();
}

/** Tutup sesi back setelah semua video yang di-capture selesai di-restore. */
export function finishPausedRestore(): void {
  restorePending = false;
  restoreUntil = 0;
  restoreExpected.clear();
}

export function isPausedRestoreActive(): boolean {
  return restorePending && Date.now() < restoreUntil;
}

/** Tandai sesi forward beserta video yang wajib di-restore. */
export function markForwardHandoff(keys: string[] = []): void {
  handoffPending = true;
  handoffUntil = Date.now() + HANDOFF_WINDOW_MS;
  handoffExpected = new Set(keys);
}

/** Tutup sesi forward setelah gallery selesai membaca state video. */
export function finishForwardHandoff(): void {
  handoffPending = false;
  handoffUntil = 0;
  handoffExpected.clear();
}

export function isForwardHandoffActive(): boolean {
  return handoffPending && Date.now() < handoffUntil;
}

/**
 * Simpan posisi semua video di dalam root sebelum route di-unmount.
 * Mengembalikan key yang tersimpan supaya pemanggil bisa membentuk sesi
 * restore yang hanya menunggu video-video itu.
 */
export function captureVideoState(
  root: ParentNode | null,
  projectSlug: string,
): string[] {
  if (!root || typeof window === "undefined") return [];

  const captured: string[] = [];

  root.querySelectorAll("video").forEach((video) => {
    const src = normalizeSrc(
      video.currentSrc || video.getAttribute("src") || "",
    );

    if (!src) return;

    const key = keyOf(projectSlug, src);

    states.set(key, {
      time: video.currentTime,
      paused: video.paused,
      savedAt: Date.now(),
    });
    captured.push(key);
  });

  const now = Date.now();
  states.forEach((state, key) => {
    if (now - state.savedAt > TTL_MS) states.delete(key);
  });

  return captured;
}

/**
 * Buang key sesi back yang videonya tidak ikut ter-render di Home (mis. extra
 * gallery yang tidak punya back layer di kartu). Tanpa ini sesi bisa menggantung
 * 30 detik dan menahan autoplay video yang sebenarnya sudah selesai restore.
 */
export function prunePausedRestore(root: ParentNode | null): void {
  if (!root || !isPausedRestoreActive() || restoreExpected.size === 0) return;

  const present = new Set<string>();

  root.querySelectorAll("video").forEach((video) => {
    const src = normalizeSrc(
      video.currentSrc || video.getAttribute("src") || "",
    );

    if (src) present.add(src);
  });

  restoreExpected.forEach((key) => {
    const separator = key.indexOf("::");
    const src = separator === -1 ? "" : key.slice(separator + 2);

    if (!present.has(src)) restoreExpected.delete(key);
  });

  if (restoreExpected.size === 0) {
    window.setTimeout(finishPausedRestore, 0);
  }
}

/** Fallback kalau tidak ada video yang sempat di-capture (mis. sedang view detail). */
export function getProjectStateKeys(projectSlug: string): string[] {
  const prefix = `${projectSlug}::`;
  const now = Date.now();

  return Array.from(states.keys()).filter((key) => {
    if (!key.startsWith(prefix)) return false;

    const state = states.get(key);
    return Boolean(state && now - state.savedAt <= TTL_MS);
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

/**
 * Batas bawah posisi yang dianggap "sudah pernah berjalan". Video yang
 * di-pause di detik 0 tidak perlu ditahan: autoplay dari 0 sama saja dan
 * lebih sederhana daripada pause tanpa alasan.
 */
const MIN_RESTORE_TIME = 0.05;

/**
 * Dipakai JSX supaya tidak ada frame yang sempat autoplay sebelum restore.
 * Dicek terhadap key sesi aktif (back maupun forward), bukan sembarang state,
 * supaya video project lain yang punya state lama tidak ikut tertahan.
 */
export function shouldStartPaused(projectSlug: string, src: string): boolean {
  if (typeof window === "undefined") return false;

  const key = keyOf(projectSlug, src);
  const expected =
    (isPausedRestoreActive() && restoreExpected.has(key)) ||
    (isForwardHandoffActive() && handoffExpected.has(key));

  if (!expected) return false;

  const state = getVideoState(projectSlug, src);

  return Boolean(state && state.time > MIN_RESTORE_TIME);
}

/**
 * Jalur back: pause dulu, lalu seek. Bisa dipanggil sebelum metadata tersedia,
 * jadi posisi sudah benar saat snapshot View Transition diambil.
 */
export function restoreVideoState(
  video: HTMLVideoElement,
  projectSlug: string,
  src: string,
): boolean {
  if (!isPausedRestoreActive()) return false;

  const key = keyOf(projectSlug, src);
  const state = getVideoState(projectSlug, src);

  if (!state || !restoreExpected.has(key)) return false;

  video.pause();

  if (!seekVideo(video, state.time)) return false;

  noteRestored(key, restoreExpected, finishPausedRestore);

  return true;
}

/**
 * Handoff Home -> project: hanya seek, tidak memanggil play(). Effect
 * `morphOpen` di gallery yang memutar setelah animasi selesai.
 */
export function restoreForwardHandoff(
  video: HTMLVideoElement,
  projectSlug: string,
  src: string,
): boolean {
  if (!isForwardHandoffActive()) return false;

  const key = keyOf(projectSlug, src);
  const state = getVideoState(projectSlug, src);

  if (!state || !handoffExpected.has(key)) return false;

  if (!seekVideo(video, state.time)) return false;

  noteRestored(key, handoffExpected, finishForwardHandoff);

  return true;
}
