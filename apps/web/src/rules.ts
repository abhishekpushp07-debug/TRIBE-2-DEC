/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// VD-717.05: the rules, the terms and the privacy notice for a guest, with their dates and older editions.
import { answer, dateOf, language, link, part, say, start } from "./page.ts";

interface Text {
  edition: number;
  locale: string;
  body: string;
  publishedAt: string;
  /** One line above a text that is not what the reader asked for. */
  line?: string | null;
}
interface Edition {
  scope: string;
  edition: number;
  publishedAt: string;
}
interface Rules {
  items: Text[];
  editions: Edition[];
  codes: Record<string, string>;
}
interface Languages {
  items: { locale: string; name: string }[];
}
const isRules = (it: unknown): it is Rules =>
  typeof it === "object" && it !== null && "items" in it;
const isText = (it: unknown): it is Text => typeof it === "object" && it !== null && "body" in it;
const hasNames = (it: unknown): it is Languages => isRules(it) && !("codes" in it);

const NAMES: Record<string, { en: string; hi: string }> = {
  community: { en: "Community rules", hi: "समुदाय के नियम" },
  creator: { en: "Creator terms", hi: "क्रिएटर की शर्तें" },
  privacy: { en: "Privacy notice", hi: "निजता सूचना" },
};
const AWAY = {
  en: "The rules cannot be shown right now. Please try again in a moment.",
  hi: "नियम अभी नहीं दिखाए जा सकते। थोड़ी देर बाद फिर कोशिश करें।",
};
const nameOf = (scope: string): string => say(NAMES[scope] ?? { en: scope, hi: scope });
const numbered = (edition: number, publishedAt: string): string =>
  `${say({ en: "Edition", hi: "संस्करण" })} ${String(edition)}, ${dateOf(publishedAt)}`;

/** One block of a text: "# Title", "## Paragraph {#name}" or plain words. */
function block(words: string): HTMLElement {
  const [, title, id] = /^## (.+) \{#([a-z-]+)\}$/u.exec(words) ?? [];
  if (title !== undefined && id !== undefined) return part("h3", title, { id });
  return words.startsWith("# ") ? part("h2", words.slice(2)) : part("p", words);
}
function section({ locale, body, edition, publishedAt, line }: Text): HTMLElement {
  const made = part("section", "", { lang: locale, dir: "auto" });
  const [title = "", ...rest] = body.split(/\n{2,}/u).map(block);
  const under = part("p", numbered(edition, publishedAt), { class: "small", lang: language() });
  made.append(title, under, ...rest);
  if (typeof line === "string") made.prepend(part("p", line, { class: "note" }));
  return made;
}

/** The notice with its choice of 23 languages. */
async function notice(locale: string): Promise<HTMLElement> {
  const made = part("div");
  const text = await answer(`privacy/${locale}`, isText);
  const languages = await answer("privacy", hasNames);
  if (text === null || languages === null) return made;
  const choice = document.createElement("select");
  for (const { locale: code, name } of languages.items)
    choice.append(part("option", name, { value: code, lang: code }));
  choice.value = locale;
  choice.addEventListener("change", () => {
    void notice(choice.value).then((next) => {
      made.replaceWith(next);
    });
  });
  const label = part("label", say({ en: "Language of the notice ", hi: "सूचना की भाषा " }));
  label.append(choice);
  made.append(label, section(text));
  return made;
}
function list(editions: Edition[]): HTMLElement[] {
  const lines = editions.map(({ scope, edition, publishedAt }) => {
    const line = part("li");
    const text = `${nameOf(scope)}, ${numbered(edition, publishedAt).toLowerCase()}`;
    line.append(link(text, `?scope=${scope}&edition=${String(edition)}`));
    return line;
  });
  const all = part("ul");
  all.append(...lines);
  return [part("h2", say({ en: "All editions", hi: "सभी संस्करण" })), all];
}

const inMine = (texts: Text[]): Text[] => texts.filter(({ locale }) => locale === language());
async function older(scope: string, edition: string): Promise<HTMLElement[]> {
  const { items } = (await answer(`rules/${scope}/${edition}`, isRules)) ?? { items: [] };
  const shown = inMine(items).length > 0 ? inMine(items) : items;
  const line = say({ en: "This is an older edition.", hi: "यह पुराना संस्करण है।" });
  const back = link(say({ en: "Read the current one", hi: "अभी का संस्करण पढ़ें" }), "rules.html");
  return [...shown.map((text) => section({ ...text, edition: Number(edition), line })), back];
}
async function current(): Promise<{ parts: HTMLElement[]; codes: Record<string, string> }> {
  const rules = await answer("rules", isRules);
  if (rules === null) return { parts: [part("p", say(AWAY))], codes: {} };
  const texts = inMine(rules.items).map(section);
  return {
    parts: [...texts, await notice(language()), ...list(rules.editions)],
    codes: rules.codes,
  };
}

await start(async () => {
  const main = document.querySelector("main");
  const asked = new URLSearchParams(location.search);
  const [scope, edition] = [asked.get("scope"), asked.get("edition")];
  if (scope !== null && edition !== null) {
    main?.replaceChildren(...(await older(scope, edition)));
    return;
  }
  const { parts, codes } = await current();
  main?.replaceChildren(...parts);
  // A link names a paragraph, or the code of a refusal that the paragraph explains.
  const name = location.hash.slice(1);
  document.getElementById(codes[name] ?? name)?.scrollIntoView();
});
