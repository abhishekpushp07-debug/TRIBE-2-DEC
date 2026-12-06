// The active language comes from the browser (navigator.languages), exactly as on Expo web. The table is generated
// from mobile/src/i18n/strings.ts; a missing Hindi value falls back to English.
import { strings } from "../generated/strings.js";
import { webStrings } from "./web-strings.js";

export function pick(e, lang) {
  return (lang === "hi" && e.hi) || e.en;
}

/** First supported language in the user's preference list; English otherwise. */
export function pickLanguage(locales) {
  for (const l of locales) {
    const base = l.toLowerCase().split(/[-_]/)[0];
    if (base === "hi") return "hi";
    if (base === "en") return "en";
  }
  return "en";
}

function deviceLocales() {
  const nav = globalThis.navigator;
  if (nav?.languages?.length) return [...nav.languages];
  if (nav?.language) return [nav.language];
  try {
    return [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

export const language = pickLanguage(deviceLocales());

export function t(key) {
  const e = strings[key];
  if (!e) throw new Error(`unknown string key: ${key}`);
  return pick(e, language);
}

/** A string when the table has the key, else the fallback (as mobile tMaybe): labels for codes the server sends. */
export function tMaybe(key, fallback) {
  const e = strings[key];
  return e ? pick(e, language) : fallback;
}

/** The few web-only lines (i18n/web-strings.js), picked the same way. */
export function tWeb(key) {
  const e = webStrings[key];
  if (!e) throw new Error(`unknown web string key: ${key}`);
  return pick(e, language);
}
