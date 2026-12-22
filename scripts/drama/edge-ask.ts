// Asks an edge, our copy or a real one, for all that we rely on: the thirty cases of edge-cases.ts (VD-304.12), and how it refuses a
// file that it holds, with the time of each refusal and the words that tell which of the two checks spoke (VD-304.11).
//   node scripts/drama/edge-ask.ts    with the worker's EDGE_ and STORE_ settings and the API's EDGE_KEY_ID and EDGE_SIGNING_KEY
// It keeps small files of its own under p/ while it runs. Its lines on the block list name things of its own and end in an hour.
import { setTimeout as sleep } from "node:timers/promises";
import { loadConfig } from "@tribe/policy";
import { openStore } from "@tribe/store";
import { type HeldList, openList } from "../../apps/worker/dist/src/edge/list.js";
import { blockNow, type Shelf } from "../../apps/worker/dist/src/safety/outside.js";
import { openPurge } from "../../apps/worker/dist/src/watch/edge.js";
import { runCases } from "./edge-cases.ts";
import { FILE, hex, type Site, Stage } from "./edge-stage.ts";

const MOST_MS = 120_000;
interface AskSite extends Site {
  store: Site["store"] & Shelf;
  list: HeldList | null;
}
export interface Refused {
  name: string;
  status: number;
  /** From the order to the first refusal. */
  ms: number;
  /** A refusal of ours has none. */
  words: string;
}
export async function runOrder(site: AskSite): Promise<Refused[]> {
  const s = new Stage(site);
  const number = hex(8);
  const [pass, cut] = [s.pass(), s.pass(600, `${s.pack}/${FILE}`, number)];
  const spoiled = pass.replace(/(?<=Signature=|HS256-)./u, (c) => (c === "A" ? "B" : "A"));
  const plays = async () => {
    if ((await s.ask({ target: pass })).status !== 200) throw new Error("an honest pass fails");
  };
  const refused = async (name: string, target: string, order?: Promise<void>): Promise<Refused> => {
    const from = performance.now();
    await order;
    for (;;) {
      const { status, body } = await s.ask({ target });
      const ms = Math.round(performance.now() - from);
      if (status !== 200 || ms > MOST_MS) return { name, status, ms, words: body.slice(0, 80) };
      await sleep(200);
    }
  };
  const block = (kind: "pass" | "drama", name: string) =>
    blockNow(site.store, { kind, name, hours: 1, by: "edge-ask", why: "VD-304.11" }, site.list);

  await s.put("abcd")();
  await plays();
  const seen = [
    await refused("a changed signature", spoiled),
    await refused("the same on a path that our check refuses too", spoiled.replace(FILE, "%2e")),
    await refused("a blocked pass, well signed", cut, block("pass", number)),
  ];
  await plays();
  seen.push(await refused("a blocked drama", pass, block("drama", s.drama)));
  await s.drop();
  return seen;
}

if (import.meta.main) {
  // The registry asks every program for its database; this one has none.
  const cfg = loadConfig("worker", { ...process.env, DATABASE_URL: "none" });
  const [store, purge, list] = [openStore(cfg), openPurge(cfg), openList(cfg)];
  if (!store || !purge) throw new Error("a STORE_ setting or EDGE_SUPPLIER is missing");
  const site = { env: process.env, store, purge, list };
  const seen = await runCases(site);
  for (const one of seen) console.log(JSON.stringify(one));
  const other = seen.filter(({ want, saw }) => want !== saw).length;
  console.log(`${seen.length} cases at ${cfg.EDGE_SUPPLIER}, ${other} differ`);
  if (other > 0) process.exitCode = 1;
  for (const one of await runOrder(site)) console.log(JSON.stringify(one));
}
