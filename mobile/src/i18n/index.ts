// The active language comes from the device (web: navigator.languages; native: the Intl locale).
import { useMemo } from "react";

import { lookup, pickLanguage, strings, type Language, type StringKey } from "./strings";

export type { Language, StringKey };

function deviceLocales(): string[] {
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
  if (nav?.languages?.length) return [...nav.languages];
  if (nav?.language) return [nav.language];
  try {
    return [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

export const language: Language = pickLanguage(deviceLocales());

export function t(key: StringKey): string {
  return lookup(key, language);
}

/** T19 P3b: copy for a code the server sent (a lane, a reason code, an action): its string when there is one, else
 *  the fallback (the code itself), so a new server code shows up without an app release. */
export function tMaybe(key: string, fallback: string): string {
  return key in strings ? lookup(key as StringKey, language) : fallback;
}

export function useStrings() {
  return useMemo(() => ({ t, language }), []);
}
