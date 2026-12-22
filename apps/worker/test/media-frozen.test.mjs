// VD-206 with real time: a worker that stands still for 90 s comes back when another one has long finished its file.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import * as dbs from "../../../db/testdb.mjs";
import { Jobs } from "../dist/src/media/jobs.js";
import { asWorker, clip, openShop } from "../dist/test/media/shop.js";
import { live } from "../dist/test/media/verdicts.js";

const { root, admin, pool, put, next, row, stored } = await openShop("frozen", dbs);
/** @param {string} id */
const worker = (id) => new Jobs(asWorker(pool, id), id);

test(
  "VD-206 a worker frozen for 90 s: another finishes its file, and what the first one writes afterwards touches nothing",
  { timeout: 300_000 },
  async () => {
    const s = await put(await clip(`${root}/film.mp4`));
    /** @type {PromiseWithResolvers<void>} */
    const stopped = Promise.withResolvers();
    let thaw = Promise.resolve();
    /** @type {import("../dist/src/media/jobs.js").Job[]} */
    const held = [];
    const own = worker("first");
    const jobs = Object.assign(Object.create(own), {
      /** @type {typeof own.claim} */
      claim: async (line) => {
        const job = await own.claim(line);
        if (job) held.push(job);
        return job;
      },
      // While it stands still it renews no lease and writes no result.
      /** @type {typeof own.beat} */
      beat: (...args) => thaw.then(() => own.beat(...args)),
      /** @type {typeof own.hold} */
      hold: (...args) => thaw.then(() => own.hold(...args)),
    });
    // It stops in the middle: 360 is in the store and the judge looks at the first picture.
    const score = async () => {
      thaw = pause(90_000);
      stopped.resolve();
      await thaw;
      return 0;
    };
    const first = next("long", { jobs, judge: { name: "frozen", score } });
    await stopped.promise;
    await pause(62_000);
    assert.equal(await next("long", { jobs: worker("second") }), "ready", "the lease has ended");
    const after = await row(s);
    assert.equal(await first, "lost");
    const [job] = held;
    assert.ok(job);
    const never = () => assert.fail("a late result was written");
    const late = [own.beat(job, "pack", 90), own.finish(job, never), own.fail(job, "late")];
    assert.deepEqual(await Promise.all(late), [false, false, false], "its three writes");
    assert.deepEqual(await row(s), after, "the row is as the second worker left it");
    const names = await stored(`p/${s.drama}`);
    assert.ok(
      names.every((key) => key.startsWith(`p/${s.drama}/${String(after.package)}/`)),
      "one package",
    );
    assert.deepEqual([after.state, await live(admin, s)], ["ready", true]);
  },
);
