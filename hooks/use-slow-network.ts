"use client";

import { useSyncExternalStore } from "react";

import { isSlowNetwork } from "@/lib/network-capability";

const noopSubscribe = () => () => {};

/** Server selalu mengembalikan false; klien membaca Connection API setelah mount. */
export function useSlowNetwork(): boolean {
  return useSyncExternalStore(noopSubscribe, isSlowNetwork, () => false);
}
