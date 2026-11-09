"use client";

import { useEffect } from "react";
import { preloadSounds } from "@/lib/sound";

export default function SoundPreloader() {
  useEffect(() => {
    const load = () => void preloadSounds();
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(load, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = (window as Window).setTimeout(load, 1500);
    return () => window.clearTimeout(t);
  }, []);

  return null;
}
