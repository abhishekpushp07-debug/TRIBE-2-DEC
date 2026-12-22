// VD-403.12, VD-420.07 (plan 07): what the ranking of a large catalogue costs. 2,000 dramas by default; SCALE_DRAMAS=100000 is
// the measured size.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { Stage } from "./drama.ts";
import { fillCatalogue } from "./feed-scale.ts";
import { regulars, standIn, watch } from "./feed-watch.ts";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { refreshInputs } from "../../apps/worker/dist/src/feed/inputs.js";

const DRAMAS = Number(process.env.SCALE_DRAMAS ?? 2000);
const s = await Stage.open("feed_rank_scale");
after(() => s.close());
await fillCatalogue(s, DRAMAS);

test("VD-420.07, VD-403.12 one drama in twenty was watched: only those are written, then only what is new", async (t) => {
  await standIn(s);
  await regulars(s, 5000);
  const active = (
    await s.seed("select id from app.dramas order by id limit $1", [DRAMAS / 20])
  ).map((row) => row.id);
  const crowds = active.flatMap((drama, i) =>
    [-2, -1, 0].map((day) => ({
      drama,
      day,
      first: 1 + (i % 4000),
      viewers: 40,
      on: 1 + (i % 40),
    })),
  );
  await watch(s, crowds);
  const desk = { pool: s.worker, worker: "w-1" };
  /** @type {string[]} */
  const lines = [];
  /** @param {string} what @param {() => Promise<number>} work */
  const timed = async (what, work) => {
    const start = performance.now();
    const written = await work();
    lines.push(`${what} ${written} in ${Math.round(performance.now() - start)} ms`);
    return written;
  };
  assert.equal(await timed("inputs written", () => refreshInputs(desk, new Date())), active.length);
  assert.equal(await timed("inputs again", () => refreshInputs(desk, new Date())), 0);
  await watch(
    s,
    active.slice(0, 50).map((drama) => ({ drama, first: 4500, viewers: 3, on: 1 })),
  );
  assert.equal(await timed("inputs after 50 changed", () => refreshInputs(desk, new Date())), 50);
  await timed("lists built", () => buildFeed(desk, new Date()));
  t.diagnostic(
    `${lines.join(", ")}; ${crowds.length * 60} viewer rows, ${DRAMAS} dramas, load ${loadavg().join(" ")}`,
  );
});
