// When not all of a thing went (VD-703.07, VD-704.01): a notice's detail names the part of it, or the acts that a pause stops.
type Both<T> = Record<"en" | "hi", T>;
export const PARTS: Readonly<Record<string, Both<(it: string) => string>>> = {
  cover: { en: (it) => `the cover of ${it}`, hi: (it) => `${it} के कवर` },
  trailer: { en: (it) => `the trailer of ${it}`, hi: (it) => `${it} के ट्रेलर` },
  captions: { en: (it) => `captions of ${it}`, hi: (it) => `${it} के कैप्शन` },
  sound: { en: (it) => `a sound track of ${it}`, hi: (it) => `${it} के साउंड ट्रैक` },
  // The channel of somebody who shows nothing there is the name below their comments.
  name: { en: () => "your public name", hi: () => "आपके सार्वजनिक नाम" },
};
export const ACTS: Readonly<Record<string, Both<string>>> = {
  upload: { en: "upload", hi: "अपलोड" },
  release: { en: "release", hi: "रिलीज़" },
  comment: { en: "comment", hi: "टिप्पणी" },
  change: { en: "change your channel or delete anything", hi: "चैनल में बदलाव" },
};
export function partOf(it: string, detail: string | null, language: "en" | "hi"): string {
  const part = detail === null ? undefined : PARTS[detail];
  return part === undefined ? it : part[language](it);
}
/** Without a name the pause stops them all. */
export function actsOf(detail: string | null, language: "en" | "hi"): string {
  const names = detail === null ? Object.keys(ACTS) : detail.split("_");
  const words = names.flatMap((name) => ACTS[name]?.[language] ?? []);
  return new Intl.ListFormat(language, { type: "disjunction" }).format(words);
}
