// The active language comes from the device (web: navigator.languages; native: the Intl locale).
import { useMemo } from "react";

import { lookup, pickLanguage, type Language, type StringKey } from "./strings";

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

export function useStrings() {
  return useMemo(() => ({ t, language }), []);
}
