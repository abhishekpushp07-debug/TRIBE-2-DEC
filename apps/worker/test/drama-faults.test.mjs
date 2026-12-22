// VD-824.22: staff hear of a version of the app that crashes for one phone in a hundred, by name and within ten minutes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { systemClock } from "@tribe/policy";
import { admin, built, uuid, worker } from "../../../db/test/drama-lab.ts";

const { watchLoops } = await built("apps/worker/dist/src/watch/loop.js");

/** Phones that play now, one record each. */
const phones = (/** @type {string} */ app, /** @type {number} */ n) =>
  admin.query(
    `insert into app.watch_events (happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, stall_ms, source, outcome, app)
     select now(), gen_random_uuid(), gen_random_uuid(), $1, n, 1000, 1000, 0, 1000, 0, 'feed', 'playing', $2 from generate_series(1, $3::integer) n`,
    [uuid(), app, n],
  );
const faults = (
  /** @type {string} */ app,
  /** @type {string} */ kind,
  /** @type {(string | null)[]} */ places,
) =>
  admin.query(
    "insert into app.app_faults (id, happened, app, kind, place) select gen_random_uuid(), now() - interval '3 hours', $1, $2, p from unnest($3::text[]) p",
    [app, kind, places],
  );

/** The loops of the worker by name, and what they said. */
function started() {
  /** @type {Record<string, { ms: number, step: () => Promise<boolean> }>} */
  const loops = {};
  /** @type {object[]} */
  const said = [];
  const every = (/** @type {string} */ name, /** @type {number} */ ms, /** @type {any} */ step) => {
    loops[name] = { ms, step };
  };
  const log = (/** @type {string} */ msg, /** @type {object} */ more) =>
    said.push({ msg, ...more });
  const edge = { purge: null, store: null, pool: worker };
  watchLoops(every, { pool: worker, worker: "w-faults", clock: systemClock, log, edge });
  return { loops, said };
}

test("VD-824.22 1% of the phones of a version crash: the next look names version, kind and place; fewer, or a handful, name nothing", async () => {
  const { loops, said } = started();
  const look = loops.watch_faults;
  assert.ok(look, "nobody looks at the crashes of the phones");
  assert.ok(look.ms <= 300_000);
  assert.equal(await look.step(), false);
  assert.deepEqual(said, [], "nothing told, nothing said");

  await phones("2.0.0", 1000);
  await phones("1.9.0", 1000);
  await phones("3.0.0", 60);
  const place = "IllegalStateException dev.tribe.app.play.Engine.open:41";
  await faults("2.0.0", "crash", [...Array(7).fill(place), ...Array(3).fill("OutOfMemoryError")]);
  await faults("2.0.0", "hang", Array(9).fill(null));
  await faults("1.9.0", "crash", Array(9).fill(place));
  await faults("3.0.0", "crash", Array(4).fill(place));
  await look.step();
  const named = { app: "2.0.0", kind: "crash", faults: 10, phones: 1000, place };
  assert.deepEqual(said, [{ msg: "app_version_faults", ...named }]);
});
