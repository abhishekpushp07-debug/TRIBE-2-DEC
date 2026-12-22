/// <reference lib="dom" />
// The Studio's help as a creator meets it: its files on a port of this machine, read by a real browser on a small phone.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import type { TestContext } from "node:test";
import { type Browser, chromium, type LaunchOptions, type Page } from "playwright";

export const HELP = join(import.meta.dirname, "../../../apps/web/studio/help");
export const LANGUAGES = ["en", "hi"] as const;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

/** Playwright's own build, the one that this machine has instead, or the Chrome of GitHub's machines. */
async function browser(): Promise<Browser> {
  const folder = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  const others: LaunchOptions[] = [
    { executablePath: join(folder, "chromium") },
    { channel: "chrome" },
  ];
  let started = chromium.launch();
  for (const way of others) started = started.catch(() => chromium.launch(way));
  return started;
}

export interface Site {
  page: Page;
  /** The address of the help, with a slash at its end. */
  url: string;
  /** Every path that the browser asked for. */
  asked: string[];
}
export async function openSite(t: TestContext): Promise<Site> {
  const asked: string[] = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://help").pathname;
    asked.push(path);
    const file = join(HELP, normalize(path.replace(/^\/studio\/help\//u, "")));
    readFile(file).then(
      (bytes) => res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "" }).end(bytes),
      () => res.writeHead(404).end(),
    );
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const own = await browser();
  t.after(async () => {
    await own.close();
    server.close();
  });
  const at = server.address();
  const port = typeof at === "object" && at !== null ? at.port : 0;
  const page = await own.newPage({ viewport: { width: 360, height: 740 } });
  return { page, url: `http://127.0.0.1:${String(port)}/studio/help/`, asked };
}

interface First {
  id: string;
  tag: string;
  text: string;
  /** How far down the glass it begins. */
  top: number;
}
/** What stands first in the text of the open page. */
export const firstOf = (page: Page): Promise<First | null> =>
  page.evaluate(() => {
    const all = Array.from(document.querySelectorAll("main > *"));
    const first = all.find((one) => one.checkVisibility());
    if (first === undefined) return null;
    const { id, localName: tag, textContent: text } = first;
    return { id, tag, text, top: first.getBoundingClientRect().top };
  });

/** At `percent` of the usual letters: words broken over two lines (after a hyphen a line may end), and how far the page is wider
 * than the glass. */
export const strain = (page: Page, percent: number): Promise<{ broken: string[]; wider: number }> =>
  page.evaluate((share) => {
    const root = document.documentElement;
    const usual = Number.parseFloat(getComputedStyle(root).fontSize);
    root.style.fontSize = `${String((usual * share) / 100)}px`;
    const broken: string[] = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const node = texts.currentNode;
      for (const word of (node.nodeValue ?? "").matchAll(/[^\s-]+-?/gu)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const lines = new Set(Array.from(range.getClientRects(), (box) => Math.round(box.top)));
        if (lines.size > 1) broken.push(word[0]);
      }
    }
    return { broken, wider: root.scrollWidth - root.clientWidth };
  }, percent);
