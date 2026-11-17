/**
 * network-capability.ts — deteksi koneksi hemat data / lambat.
 *
 * Dipakai untuk melewati prefetch route dan preload media yang tidak penting.
 * Aman di server (selalu false) sehingga tidak mengubah output hydration.
 */

type ConnectionInfo = {
  saveData?: boolean;
  effectiveType?: string;
};

function getConnection(): ConnectionInfo | undefined {
  if (typeof navigator === "undefined") return undefined;

  return (navigator as Navigator & { connection?: ConnectionInfo }).connection;
}

/** Save-Data aktif atau koneksi 2G: lewati prefetch route & warm-up gambar. */
export function isConstrainedNetwork(): boolean {
  const connection = getConnection();

  if (!connection) return false;

  if (connection.saveData) return true;

  return (
    connection.effectiveType === "slow-2g" ||
    connection.effectiveType === "2g"
  );
}

/** Termasuk 3G: turunkan preload video dari `auto` ke `metadata`. */
export function isSlowNetwork(): boolean {
  return isConstrainedNetwork() || getConnection()?.effectiveType === "3g";
}
