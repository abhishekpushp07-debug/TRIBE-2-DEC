// The scripts of the web pages. The build writes each file of this folder as one module; a page gets all that its first one asks
// for in a single file, so that a slow line pays one way there and back. The name holds the hash of the text.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const PAGES = ["screen"] as const;
export type Script = (typeof PAGES)[number];
const NEEDS = /require\("\.\/([\w-]+)"\)/gu;
/** Lines that hold nothing but a comment: a browser has no use for them. */
const COMMENT = /^\s*(?:\/\/|\/\*|\*).*\n/gmu;

/** The modules that one asks for, itself among them, each once. */
async function modules(name: string, known: Map<string, string>): Promise<Map<string, string>> {
  if (known.has(name)) return known;
  known.set(name, "");
  const text = (await readFile(join(__dirname, `${name}.js`), "utf8")).replaceAll(COMMENT, "");
  known.set(name, text);
  const needs = Array.from(text.matchAll(NEEDS), ([, needed = ""]) => modules(needed, known));
  await Promise.all(needs);
  return known;
}
async function script(name: Script): Promise<string> {
  const parts = [...(await modules(name, new Map()))].map(
    ([one, text]) => `${JSON.stringify(`./${one}`)}:(exports,require)=>{${text}}`,
  );
  return `(()=>{const m={${parts.join(",\n")}},d={},r=(n)=>{if(!d[n]){d[n]={};m[n](d[n],r)}return d[n]};r("./${name}")})();`;
}
interface File {
  name: string;
  text: string;
}
async function named(page: Script): Promise<[Script, File]> {
  const text = await script(page);
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 16);
  return [page, { name: `${page}.${hash}.js`, text }];
}
const kept: { files: Readonly<Record<string, File>> } = { files: {} };
/** Called once at boot. A script that is not there stops the start, not the first viewer. */
export async function loadScripts(): Promise<void> {
  kept.files = Object.fromEntries(await Promise.all(PAGES.map(named)));
}

export const scriptAt = (page: Script): string =>
  `/api/v1/public/web/${kept.files[page]?.name ?? ""}`;
/** By the name in an address. An old page asks for an old hash and gets today's file. `now`: the hash is today's. */
export function fileAt(name: string): { text: string; now: boolean } | null {
  const found = kept.files[name.split(".")[0] ?? ""];
  return found ? { text: found.text, now: found.name === name } : null;
}
