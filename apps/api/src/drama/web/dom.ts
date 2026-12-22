/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Small helpers of the page's scripts. Runs in the browser. Nothing here takes markup: what a creator wrote stays text.
import { isLanguage, isWord, type Language, say, type Word } from "./texts";

/** A part of the page by its name; the server wrote every one of them. */
export function part<T extends Element>(id: string, kind: new () => T): T {
  const found = document.querySelector(`#${id}`);
  if (found instanceof kind) return found;
  throw new Error(`the page has no ${id}`);
}
export function make<K extends keyof HTMLElementTagNameMap>(
  name: K,
  inside: string | readonly Node[] = "",
  marks: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const made = document.createElement(name);
  made.append(...(typeof inside === "string" ? [inside] : inside));
  for (const mark of Object.entries(marks)) made.setAttribute(...mark);
  return made;
}

/** A browser that lets no page keep anything answers with an error. The pages work without it. */
function allowed<T>(work: () => T, otherwise: T): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof DOMException) return otherwise;
    throw error;
  }
}
/** What this browser remembers. */
export const kept = {
  read: (name: string): string | null => allowed(() => localStorage.getItem(name), null),
  write: (name: string, text: string): void => {
    allowed(() => {
      localStorage.setItem(name, text);
    }, undefined);
  },
};

const LANGUAGE = "tribe.language";
/** The words on the page, in the language the viewer chose, or else the first of his browser that we speak. */
export class Words {
  language: Language;
  constructor() {
    const chosen = kept.read(LANGUAGE);
    const own = navigator.languages.map((tag) => tag.slice(0, 2));
    this.language = isLanguage(chosen) ? chosen : (own.find(isLanguage) ?? "en");
  }
  say(word: Word, n: string | number = ""): string {
    return say(word, this.language, n);
  }
  turn(): void {
    this.language = this.language === "hi" ? "en" : "hi";
    kept.write(LANGUAGE, this.language);
    this.write(document.documentElement);
  }
  /** Writes every word that is marked: `data-say` for a text, `data-name` for the name of a button, `data-n` for its number. */
  write(root: HTMLElement): void {
    document.documentElement.lang = this.language;
    for (const one of root.querySelectorAll<HTMLElement>("[data-say], [data-name]")) {
      const { say: text, name, n = "" } = one.dataset;
      if (isWord(text)) one.textContent = this.say(text, n);
      if (isWord(name)) one.setAttribute("aria-label", this.say(name, n));
    }
  }
}
