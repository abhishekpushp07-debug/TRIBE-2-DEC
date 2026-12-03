// Last input modality on web: the focus ring shows only after keyboard input, never after a click or tap.
// Native has no hover/focus-visible concept here, so it always reports "pointer".
import { useSyncExternalStore } from "react";

let keyboard = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === keyboard) return;
  keyboard = next;
  listeners.forEach((l) => l());
}

if (process.env.EXPO_OS === "web" && typeof document !== "undefined") {
  document.addEventListener("keydown", (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) set(true); }, true);
  document.addEventListener("pointerdown", () => set(false), true);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function isKeyboardModality() {
  return keyboard;
}

export function useKeyboardModality() {
  return useSyncExternalStore(subscribe, isKeyboardModality, () => false);
}
