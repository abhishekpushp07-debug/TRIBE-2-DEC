/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// What the pages under /legal/ share: the reader's language, answers that stay readable without a network, and small parts.
export type Language = "en" | "hi";
type Both = Readonly<Record<Language, string>>;

const CHOSEN = "language";
export const language = (): Language =>
  (localStorage.getItem(CHOSEN) ?? navigator.language).startsWith("hi") ? "hi" : "en";
export const say = (both: Both): string => both[language()];

/** A date as the reader's language writes it, by the calendar of India. */
export const dateOf = (iso: string): string =>
  new Intl.DateTimeFormat(`${language()}-IN`, {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));

export function part(name: string, text = "", more: Record<string, string> = {}): HTMLElement {
  const made = document.createElement(name);
  made.textContent = text;
  for (const [key, value] of Object.entries(more)) made.setAttribute(key, value);
  return made;
}
export const link = (text: string, href: string): HTMLElement => part("a", text, { href });

type Check<T> = (it: unknown) => it is T;
/** What a public address of the API says now, or what it said the last time; null when it never said anything. */
export async function answer<T>(path: string, is: Check<T>): Promise<T | null> {
  const url = `/api/v1/public/${path}`;
  const kept = await caches.open("legal-answers-1");
  try {
    const fresh = await fetch(url);
    if (fresh.ok) await kept.put(url, fresh);
  } catch (error) {
    // Without a network the reader gets the last answer.
    if (!(error instanceof TypeError)) throw error;
  }
  const known: unknown = await (await kept.match(url))?.json();
  return is(known) ? known : null;
}

/** Draws the page now and again after each change of the language. */
export async function start(draw: () => Promise<void>): Promise<void> {
  const show = async () => {
    document.documentElement.lang = language();
    await draw();
  };
  for (const button of document.querySelectorAll<HTMLElement>("[data-language]"))
    button.addEventListener("click", () => {
      localStorage.setItem(CHOSEN, button.dataset.language ?? "en");
      void show();
    });
  await navigator.serviceWorker.register("sw.js");
  await show();
}
