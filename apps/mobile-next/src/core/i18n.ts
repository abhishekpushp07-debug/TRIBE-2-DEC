// P006 F (REQ-1513): i18next with en and hi; hi-IN → hi → en. A key missing everywhere renders empty, never its name.
import i18next from "i18next";
import en from "../i18n/en.json";
import hi from "../i18n/hi.json";
export const LANGS = ["en", "hi"] as const;
export async function createI18n(lng: string) {
  const i = i18next.createInstance();
  await i.init({ lng, resources: { en: { translation: en }, hi: { translation: hi } }, fallbackLng: { "hi-IN": ["hi", "en"], default: ["en"] },
    interpolation: { escapeValue: false }, returnNull: false, parseMissingKeyHandler: () => "", initAsync: false });
  return i;
}
