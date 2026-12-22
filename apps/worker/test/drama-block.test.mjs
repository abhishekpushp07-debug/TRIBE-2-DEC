// VD-307: the block list at the edge: one viewer, one phone, one free address, one drama.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  edgeHandlers,
  openEdge,
  seed,
  hour,
  status,
  refusedAfter,
  stepped,
  blockSite,
  list,
  file,
} from "../../../db/test/purge-lab.ts";
import { SUPPLIERS, edgeEnv, openDouble, store, putFiles } from "../../../db/test/edge-lab.ts";
import { worker, admin, newAccount, rowsOf, rowOf } from "../../../db/test/drama-lab.ts";

test("one viewer cut off a drama or off everything: those passes stop within 60 s at both suppliers, all others play on", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await blockSite(supplier);
    const [bad, good] = [await newAccount(), await newAccount()];
    const [x, y] = [await seed(), await seed()];
    await putFiles(x);
    await putFiles(y);
    const [badX, badY, goodX] = [await s.give(bad, x), await s.give(bad, y), await s.give(good, x)];
    assert.deepEqual(
      [await status(badX, file(x)), await status(badY, file(y)), await status(goodX, file(x))],
      [200, 200, 200],
    );
    const block = (/** @type {any} */ drama) =>
      admin.query(
        "insert into app.pass_blocks (viewer_id, drama_id, case_ref, reason) values ($1, $2, 'CASE-7', 'SHARED_PASS')",
        [bad.id, drama],
      );
    await block(x.id);
    const took = await refusedAfter(async () => (await status(badX, file(x))) === 403);
    console.log(JSON.stringify({ evidence: "VD-305.09", supplier, commit_to_refused_ms: took }));
    assert.deepEqual([await status(badY, file(y)), await status(goodX, file(x))], [200, 200]);
    assert.ok(!JSON.stringify(await list()).includes(bad.id), "the list holds no account id");
    assert.deepEqual(
      Object.keys(await list()).filter((k) => k.startsWith("pass:")),
      [`pass:${badX.number}`],
    );
    await block(null);
    await refusedAfter(async () => (await status(badY, file(y))) === 403);
    await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [bad.id]);
    await refusedAfter(
      async () => (await status(badX, file(x))) === 200 && (await status(badY, file(y))) === 200,
    );
    await s.end();
  }
});

test("a phone signed out from another phone loses its running pass, the other phone keeps its own", async () => {
  const s = await blockSite();
  const who = await newAccount();
  const x = await seed();
  await putFiles(x);
  const [a] = await rowsOf("select id from app.sessions where account_id = $1", [who.id]);
  const b = await rowOf(
    "insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at) select $1, generation, sha256(uuid_send(gen_random_uuid())), sha256(uuid_send(gen_random_uuid())), expires_at from app.sessions where id = $2 returning id",
    [who.id, a.id],
  );
  const [onA, onB] = [await s.give(who, x, a.id), await s.give(who, x, b.id)];
  await admin.query("update app.sessions set revoked_at = now() where id = $1", [b.id]);
  await refusedAfter(async () => (await status(onB, file(x))) === 403);
  assert.equal(await status(onA, file(x)), 200);
  await s.end();
});

test("a free episode that goes behind the lock, or a rating raised to UA16, ends the shared address while passes play on", async () => {
  const s = await blockSite();
  const x = await seed({ released: 8 });
  await putFiles(x);
  await admin.query("update app.dramas set free_episodes = 8 where id = $1", [x.id]);
  const holder = await s.give(await newAccount(), x);
  const [first, seventh] = [s.free(x, 0), s.free(x, 6)];
  const both = async () => [
    await status(first, "master.m3u8"),
    await status(seventh, "master.m3u8"),
    await status(holder, `${String(x.episodes[6].package)}/master.m3u8`),
  ];
  assert.deepEqual(await both(), [200, 200, 200]);
  // The catalogue refuses this for an episode that is out (TR007); the edge does not lean on that.
  await admin.query("alter table app.dramas disable trigger guard_details");
  await admin.query("update app.dramas set free_episodes = 5 where id = $1", [x.id]);
  await admin.query("alter table app.dramas enable trigger guard_details");
  await refusedAfter(async () => (await status(seventh, "master.m3u8")) === 403);
  assert.deepEqual(await both(), [200, 403, 200]);
  await admin.query(
    "update app.dramas set rating = 'UA16', descriptors = '{violence}' where id = $1",
    [x.id],
  );
  await refusedAfter(async () => (await status(first, "master.m3u8")) === 403);
  assert.deepEqual(await both(), [403, 403, 200]);
  await admin.query("update app.dramas set rating = 'U', free_episodes = 8 where id = $1", [x.id]);
  await refusedAfter(async () => (await both()).every((code) => code === 200));
  await s.end();
});

/** The package store, telling in which order it was used. @param {string[]} steps */
const watched = (steps) => ({
  ...store,
  /** @type {typeof store.putJson} */
  putJson: async (key, text) => {
    steps.push("block");
    await store.putJson(key, text);
  },
  /** @type {typeof store.remove} */
  remove: async (prefix) => {
    steps.push("close");
    await store.remove(prefix);
  },
});
/** Works through the waiting jobs up to one of this topic. @type {(outbox: any, topic: string) => Promise<unknown>} */
const work = async (outbox, topic) => {
  let got = null;
  for (let i = 0; i < 5 && got === null; i++)
    for (const job of await outbox.claim()) {
      const result = await outbox.process(job);
      if (job.topic === topic) got = result;
    }
  return got;
};

test("a removal holds by the block list alone while the supplier's purge fails, and its line goes when the files are gone", async () => {
  const env = await edgeEnv("cloudfront");
  await openDouble(env);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  const supplier = { up: false };
  /** @type {string[]} */
  const steps = [];
  const purge = () => {
    steps.push("purge");
    return supplier.up ? Promise.resolve(true) : Promise.reject(new Error("supplier down"));
  };
  const x = await seed();
  await putFiles(x);
  const signed = openEdge(env)(`p/${String(x.id)}/`, hour());
  assert.equal(await status(signed, file(x)), 200);
  await admin.query("update app.dramas set held = true where id = $1", [x.id]);
  const handlers = edgeHandlers({ purge, store: watched(steps), pool: worker });
  const { outbox, clock } = stepped(handlers, { batch: 1, maxAttempts: 5 });
  assert.equal(await work(outbox, "edge.purge"), "retry");
  const order = steps.slice(steps.indexOf("close") - 1, steps.indexOf("purge") + 1);
  assert.deepEqual(
    order.filter((step, i) => step !== order[i - 1]),
    ["block", "close", "purge"],
    "never a moment with the store open and the block off",
  );
  await refusedAfter(async () => (await status(signed, file(x))) === 403);
  const held = `package:${String(x.episodes[5].package)}`;
  assert.ok((await list())[held] > 0);
  supplier.up = true;
  for (let i = 0; i < 6; i++) {
    clock.advance(90_000);
    await work(outbox, "none");
  }
  assert.equal((await list())[held], undefined, "the line leaves the list");
  assert.notEqual(await status(signed, file(x)), 200);
});
