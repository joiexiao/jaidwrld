/**
 * lanyard-motion.ts — kontrol pause simulasi Lanyard saat theme toggle.
 *
 * Snapshot View Transition bersifat statis. Kalau simulasi tetap jalan di
 * balik snapshot, saat transisi selesai canvas live akan "loncat" ke pose
 * baru. Dengan membekukan simulasi dari sebelum capture sampai
 * `transition.finished`, pose snapshot dan pose live identik.
 *
 * Singleton ini sengaja sederhana: hanya ada satu Lanyard (halaman About).
 */

type Listener = (paused: boolean) => void;

let paused = false;
const listeners = new Set<Listener>();

export function setLanyardPaused(next: boolean): void {
  if (paused === next) return;

  paused = next;
  listeners.forEach((listener) => listener(next));
}

export function subscribeLanyardPaused(listener: Listener): () => void {
  listeners.add(listener);

  // Lanyard bisa mount di tengah window pause (navigasi cepat), jadi
  // langsung sinkronkan dengan state saat ini.
  listener(paused);

  return () => {
    listeners.delete(listener);
  };
}
