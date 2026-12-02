import type { RuntimeKind } from "@/engine/types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.__TAURI_INTERNALS__ !== "undefined"
  );
}

export function getRuntimeKind(): RuntimeKind {
  return isTauriRuntime() ? "tauri" : "browser";
}
