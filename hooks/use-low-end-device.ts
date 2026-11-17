"use client";

import { useSyncExternalStore } from "react";

import { isLowEndDevice } from "@/lib/device-capability";

const noopSubscribe = () => () => {};

/**
 * Versi hook dari isLowEndDevice(): aman untuk hydration karena server selalu
 * mengembalikan false, lalu klien membaca kapabilitas setelah mount.
 */
export function useLowEndDevice(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    isLowEndDevice,
    () => false,
  );
}
