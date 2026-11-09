// Hint/label sekali pakai per sesi. Disimpan di module scope supaya bertahan
// lintas navigasi client-side (About/detail project lalu balik), tapi otomatis
// kosong lagi saat full page refresh.
const dismissedHints = new Set<string>();

export function isIdleHintDismissed(key: string) {
  return dismissedHints.has(key);
}

export function dismissIdleHint(key: string) {
  dismissedHints.add(key);
}
