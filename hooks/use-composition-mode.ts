"use client";

import { useSyncExternalStore } from "react";

import { COMPOSITION_QUERY } from "@/lib/responsive";

let cachedMedia: MediaQueryList | null = null;

function getMedia() {
  if (cachedMedia === null && typeof window !== "undefined") {
    cachedMedia = window.matchMedia(COMPOSITION_QUERY);
  }
  return cachedMedia;
}

function subscribe(onStoreChange: () => void) {
  const media = getMedia();
  if (!media) return () => {};

  media.addEventListener("change", onStoreChange);

  return () => media.removeEventListener("change", onStoreChange);
}

function getSnapshot() {
  return getMedia()?.matches ?? false;
}

/**
 * SSR and the hydration render use the mobile composition. The client swaps
 * to desktop right after hydration, which keeps a tablet portrait from
 * mounting desktop-only UI (for example the Lanyard scene) during SSR.
 */
function getServerSnapshot() {
  return false;
}

export function useCompositionMode() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
