// VD-304.12: thirty written cases of how an edge answers. edge-ask.ts asks our copy (edge-double.ts) and the real edges the same, so
// what is proved on the copy holds outside; where a real one says something else, the copy is mended and the case is written anew.
// The public answers, and how long an old one lives when the API is dead, come with VD-306.
import { setTimeout as sleep } from "node:timers/promises";
import type { Ask } from "./edge-client.ts";
import { FILE, hex, type Site, Stage } from "./edge-stage.ts";

/** An address to ask, or something to do or to wait for in between. */
type Step = string | Ask | (() => Promise<void>);
const wait = (seconds: number) => () => sleep(seconds * 1000);
const around = (target: string, between: () => Promise<void>): Step[] => [target, between, target];
const more = (target: string, word: string) =>
  `${target}${target.includes("?") ? "&" : "?"}${word}`;
const part = (target: string, range: string): Ask => ({ target, headers: { range } });
/** Without a tag it is the one of the answer before. */
const known = (target: string, tag = ""): Ask => ({ target, headers: { "if-none-match": tag } });
function asked(step: string | Ask, tag: string): Ask {
  if (typeof step === "string") return { target: step };
  return step.headers?.["if-none-match"] === "" ? known(step.target, tag) : step;
}

type Case = [name: string, want: string | Record<string, string>, steps: (s: Stage) => Step[]];
/** Who may: signatures and what they were given for. */
const RIGHTS: Case[] = [
  ["a pass opens a file", "200 abcd", (s) => [s.pass()]],
  ["a shared address opens its package", "200 abcd", (s) => [s.shared()]],
  ["no signature", "403", (s) => [s.bare]],
  ["a pass that has ended", "403", (s) => [s.pass(-1)]],
  ["a pass ends between two files", "200 abcd, 403", (s) => around(s.pass(3), wait(4))],
  ["an ended pass, the file at the edge", "200 abcd, 403", (s) => [s.pass(), s.pass(-1)]],
  ["a pass for another drama", "403", (s) => [s.borrowed()]],
  ["the shared address of another package", "403", (s) => [s.shared(hex(16), s.pack)]],
  ["a word that nobody signed, at a pass", "403", (s) => [more(s.pass(), "utm=1")]],
  [
    "a word that nobody signed, at a shared address",
    { cloudfront: "200 abcd", bunny: "403" },
    (s) => [more(s.shared(), "utm=1")],
  ],
  ["a number at a shared address", "403", (s) => [more(s.shared(), `v=${hex(8)}`)]],
  ["coded dots", "403", (s) => [s.pass(600, `%2e%2e/${s.pack}/${FILE}`)]],
  ["two slashes", "403", (s) => [s.pass(600, `/${s.pack}/${FILE}`)]],
  ["a method that no player sends", "403", (s) => [{ target: s.pass(), method: "OPTIONS" }]],
];
/** What the edge keeps, and for how long. */
const KEPT: Case[] = [
  ["refused, then with a pass", "403, 200 abcd", (s) => [s.bare, s.pass()]],
  [
    "not there yet, then there",
    "404, 200 efgh",
    (s) => around(s.pass(600, s.late), s.put("efgh", s.late)),
  ],
  ["changed in the store", "200 abcd, 200 abcd", (s) => [s.pass(), s.put("efgh"), s.pass()]],
  ["one copy for all", "200 abcd, 200 abcd", (s) => [s.pass(), s.put("efgh"), s.shared()]],
  ["emptied", "200 abcd, 200 efgh", (s) => [s.pass(), s.put("efgh"), s.purge(), s.pass()]],
  [
    "emptied with its whole drama",
    "200 abcd, 200 efgh",
    (s) => [s.pass(), s.put("efgh"), s.purge(`p/${s.drama}/`), s.pass()],
  ],
  [
    "the package next door emptied",
    "200 abcd, 200 abcd",
    (s) => [s.pass(), s.put("efgh"), s.purge(`p/${s.drama}/${hex(16)}/`), s.pass()],
  ],
  ["gone and emptied", "200 abcd, 404", (s) => [s.pass(), s.drop, s.purge(), s.pass()]],
];
/** How a phone may ask for less than the whole file. */
const LESS: Case[] = [
  ["what the phone has already", "200 abcd, 304", (s) => [s.pass(), known(s.pass())]],
  ["another text than the phone has", "200 abcd", (s) => [known(s.pass(), '"another"')]],
  ["had already, pass ended", "200 abcd, 403", (s) => [s.pass(), known(s.pass(-1))]],
  ["a part from the middle", "206 bc", (s) => [part(s.pass(), "bytes=1-2")]],
  ["the last two bytes", "206 cd", (s) => [part(s.pass(), "bytes=-2")]],
  ["a part behind the end", "416", (s) => [part(s.pass(), "bytes=9-")]],
  ["a part with an ended pass", "403", (s) => [part(s.pass(-1), "bytes=1-2")]],
  ["the head alone", "200", (s) => [{ target: s.pass(), method: "HEAD" }]],
];

export interface Seen {
  name: string;
  want: string;
  saw: string;
}
async function play(s: Stage, steps: readonly Step[]): Promise<string> {
  const said: string[] = [];
  let tag = "";
  for (const step of steps) {
    if (typeof step === "function") await step();
    else {
      const { status, body, ...more } = await s.ask(asked(step, tag));
      tag = more.tag;
      // The words of a refusal are the supplier's own; nothing of ours may stand in them.
      said.push(status < 300 || /abcd|efgh/u.test(body) ? `${status} ${body}`.trim() : `${status}`);
    }
  }
  return said.join(", ");
}
export async function runCases(site: Site): Promise<Seen[]> {
  const supplier = site.env.EDGE_SUPPLIER ?? "";
  const seen: Seen[] = [];
  for (const [name, wanted, steps] of [...RIGHTS, ...KEPT, ...LESS]) {
    const s = new Stage(site);
    await s.put("abcd")();
    const saw = await play(s, steps(s));
    await s.drop();
    const want = typeof wanted === "string" ? wanted : String(wanted[supplier]);
    seen.push({ name, want, saw });
  }
  return seen;
}
