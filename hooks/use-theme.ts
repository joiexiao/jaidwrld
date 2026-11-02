
"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export type ResolvedTheme = Theme;

const STORAGE_KEY = "theme";
const DEFAULT_THEME: Theme = "dark";
const THEMES = ["light", "dark"] as const;

const listeners = new Set<() => void>();

let currentTheme: Theme = DEFAULT_THEME;
let initialized = false;

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;

  document.documentElement.setAttribute("data-theme", theme);
}

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return DEFAULT_THEME;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    return isTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getTheme(): Theme {
  return currentTheme;
}

function getServerTheme(): Theme {
  return DEFAULT_THEME;
}

function subscribe(listener: () => void): () => void {
  if (!initialized) {
    initialized = true;
    currentTheme = readStoredTheme();
  }

  // Re-apply theme ketika subscriber dipasang.
  // Menangani Strict Mode remount dan sinkronisasi DOM.
  applyTheme(currentTheme);

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function setTheme(theme: Theme): void {
  if (!isTheme(theme)) return;

  currentTheme = theme;

  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Abaikan jika localStorage tidak tersedia.
  }

  applyTheme(theme);
  emit();
}

export function useTheme() {
  const theme = useSyncExternalStore(
    subscribe,
    getTheme,
    getServerTheme,
  );

  return {
    theme,
    resolvedTheme: theme,
    setTheme,
    themes: THEMES,
  };
}
