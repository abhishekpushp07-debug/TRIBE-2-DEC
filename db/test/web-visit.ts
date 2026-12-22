/// <reference lib="dom" />
// A visitor of the web pages: an empty browser that was never here, what it asked the network for, what its video did and which
// cards it was shown. Test data only.
import type { BrowserContext, BrowserContextOptions, Page } from "playwright";
import type { Engine } from "./web-browser.ts";

/** One thing that the video said, with the line under the title at that moment. */
export interface Heard {
  name: string;
  line: string;
  second: number;
  /** Bytes of sound that were decoded, where the browser counts them (Chrome does). */
  sound: number;
  muted: boolean;
}
declare global {
  interface Window {
    heard: Heard[];
    /** The text of every card in the order it appeared. */
    cards: string[];
  }
  interface HTMLVideoElement {
    readonly webkitAudioDecodedByteCount?: number;
  }
}
/** Runs in the page before its own script. */
function listen(): void {
  [window.heard, window.cards] = [[], []];
  const hear = ({ type, target }: Event) => {
    if (!(target instanceof HTMLVideoElement)) return;
    const { currentTime: second, webkitAudioDecodedByteCount: sound = 0, muted } = target;
    const line = document.querySelector("#line")?.textContent ?? "";
    window.heard.push({ name: type, line, second, sound, muted });
  };
  for (const name of ["playing", "pause", "ended", "error"])
    document.addEventListener(name, hear, true);
  const look = () => {
    const card = document.querySelector<HTMLElement>("#card");
    const text = card && !card.hidden ? card.innerText : "";
    if (text !== "" && text !== window.cards.at(-1)) window.cards.push(text);
  };
  const all = { subtree: true, childList: true, attributes: true, characterData: true };
  new MutationObserver(look).observe(document, all);
}

export class Visit {
  readonly page: Page;
  readonly context: BrowserContext;
  /** Every answer of the network: "200 GET /path". */
  readonly asked: string[] = [];
  /** What the page's scripts threw and what the browser refused to run or load. */
  readonly faults: string[] = [];
  constructor(page: Page) {
    this.page = page;
    this.context = page.context();
    page.on("response", (answer) => {
      const { pathname, search } = new URL(answer.url());
      this.asked.push(`${answer.status()} ${answer.request().method()} ${pathname}${search}`);
    });
    page.on("pageerror", (error) => this.faults.push(error.message));
    page.on("console", (line) => {
      if (line.type() === "error") this.faults.push(`${line.text()} ${line.location().url}`);
    });
  }

  heard(): Promise<Heard[]> {
    return this.page.evaluate(() => window.heard);
  }
  /** The first time the video said this; it waits for it. */
  async first(name: string): Promise<Heard> {
    await this.page.waitForFunction((n) => window.heard.some((h) => h.name === n), name);
    const found = (await this.heard()).find((one) => one.name === name);
    if (!found) throw new Error(`the video never said ${name}`);
    return found;
  }
  async play(): Promise<Heard> {
    await this.page.click("#start");
    return this.first("playing");
  }
  /** The texts of the cards so far; it waits for the first. */
  async cards(): Promise<string[]> {
    await this.page.waitForFunction(() => window.cards.length > 0);
    return this.page.evaluate(() => window.cards);
  }
  /** The addresses asked for that hold this text. */
  askedFor(text: string): string[] {
    return this.asked.filter((line) => line.includes(text));
  }
}

export interface Arrival {
  engine: Engine;
  size: BrowserContextOptions;
  at: string;
}
/** Opens an address in an empty browser and hands it to `look`; the browser is gone afterwards, whatever happens. */
export async function visit<T>(
  { engine, size, at }: Arrival,
  look: (visit: Visit) => Promise<T>,
): Promise<T> {
  const context = await engine.browser.newContext({ locale: "en-IN", ...size });
  try {
    await context.addInitScript(listen);
    return await look(await open(context, at));
  } finally {
    await context.close();
  }
}
/** One more page in the same browser: what this browser keeps is there. */
export async function open(context: BrowserContext, at: string): Promise<Visit> {
  const seen = new Visit(await context.newPage());
  await seen.page.goto(at);
  return seen;
}

/** Runs `work` for every item, at most `lanes` of them at a time, and gives the results in order. */
export async function inTurn<I, O>(
  items: readonly I[],
  lanes: number,
  work: (item: I) => Promise<O>,
): Promise<O[]> {
  const waiting = [...items.entries()];
  const done: O[] = [];
  const lane = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift())
      done[next[0]] = await work(next[1]);
  };
  await Promise.all(Array.from({ length: lanes }, lane));
  return done;
}

/** How many of these addresses a page of another site can read a byte of, by script. */
export async function readable(page: Page, files: readonly string[]): Promise<number> {
  return page.evaluate(async (all) => {
    const read = async (file: string, mode: RequestMode) => (await fetch(file, { mode })).text();
    const tries = all.flatMap((file) => [read(file, "cors"), read(file, "no-cors")]);
    const texts = await Promise.allSettled(tries);
    return texts.filter((one) => one.status === "fulfilled" && one.value !== "").length;
  }, files);
}
