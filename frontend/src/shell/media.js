// Window-level media state for the shell: the rail breakpoint (REQ-2) and reduced motion. Read synchronously on the
// first render, so the first paint already has the right layout.
import { useSyncExternalStore } from "react";

import { layout } from "../generated/tokens.js";

function mediaHook(query) {
  const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query) : null;
  const subscribe = (l) => {
    mq?.addEventListener("change", l);
    return () => mq?.removeEventListener("change", l);
  };
  return () => useSyncExternalStore(subscribe, () => !!mq?.matches, () => false);
}

/** True at >= 1024 px: the five destinations become a left side rail. */
export const useWide = mediaHook(`(min-width: ${layout.railBreakpoint}px)`);
export const useReducedMotion = mediaHook("(prefers-reduced-motion: reduce)");
