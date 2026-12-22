// Searches at a steady rate on the catalogue of search-fill.ts, none of them held by any cache (VD-413.19, VD-414.11,
// VD-415.08, VD-417.08, VD-417.14).
//   node benchmarks/drama/search-load.ts <database> <seconds of each run> <calls a second> [<calls a second> ...]
// The API, the database and this program share one machine.
import { GENRES } from "../../packages/validators/dist/index.js";
import { readRules } from "../../apps/api/dist/src/drama/feed/search-key.js";
import { nonsense, slip } from "../../db/test/search-slips.ts";
import { inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";
import { adminClient } from "../../db/testdb.mjs";
import { WORDS, titleText } from "./search-fill.ts";
import { type Asked, running } from "./search-group.ts";
import { steady } from "./search-rate.ts";

const [database = "", many = "60", ...rates] = process.argv.slice(2);
const seconds = Number(many);
const print = (value: object) => {
  console.log(JSON.stringify(value));
};
const { ask, stop } = await running(database);

/** Texts as they stand while somebody types, one in five for a channel. */
function text(n: number): string {
  const drama = mixed(n) % 1_000_000;
  if (n % 5 === 0) return inRoman(titleOf((drama % 100_000) + 90_000_000, WORDS).slice(0, 2));
  const letters = Array.from(titleText(drama));
  return n % 3 === 0 ? letters.slice(0, 4 + (n % 5)).join("") : letters.join("");
}
const filters = (n: number) => ({
  language: "hi",
  genre: GENRES[n % 14] ?? "",
  complete: 1,
  length: ["short", "medium", "long"][n % 3] ?? "",
});
const kinds: Record<string, (n: number) => Asked["query"]> = {
  plain: (n) => ({ q: text(n) }),
  "a fifth misspelt": (n) => ({ q: n % 5 === 1 ? slip(titleText(mixed(n) % 1e6), n) : text(n) }),
  "30 of 100 with all filters": (n) =>
    n % 10 < 3 ? { q: inRoman([mixed(n) % 2000]), ...filters(n) } : { q: text(n) },
};
let from = 0;
/** No text comes twice, or the API's own copy would answer. */
const run = (rate: number, query: (n: number) => Asked["query"]) => {
  from += 1_000_000;
  const first = from;
  return steady({ rate, seconds }, async (n) => (await ask(query(first + n))).status === 200);
};

try {
  const admin = await adminClient(database);
  const [rule] = await readRules(admin);
  await admin.end();
  const texts = Array.from({ length: 10_000 }, (_, n) => text(n));
  const start = performance.now();
  for (const one of texts) rule?.mapped(rule.sound(one));
  print({ group: "the key of a text", us: Math.round((performance.now() - start) / 10) });

  await steady({ rate: 10, seconds: 20 }, async (n) => (await ask({ q: text(n) })).status === 200);
  for (const rate of rates.map(Number))
    for (const [group, query] of Object.entries(kinds))
      print({ group, rate, ...(await run(rate, query)) });

  const [calm = 10] = rates.map(Number);
  const storm = async (n: number) => {
    const { status } = await ask(nonsense(n + 5_000_000), { address: "192.0.2.9" });
    return status === 200;
  };
  const [normal, refused] = await Promise.all([
    run(calm, kinds.plain ?? ((n) => ({ q: text(n) }))),
    steady({ rate: 500, seconds }, storm),
  ]);
  print({ group: "plain, while one address sends 500 nonsense words a second", ...normal });
  print({ group: "that address: failed means refused", ...refused });
} finally {
  await stop();
}
