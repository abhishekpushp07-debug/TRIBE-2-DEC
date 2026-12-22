// VD-215, VD-307: a cover lies in a folder that is open to everybody, so a takedown has to move it as well.
import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, rowOf, rowsOf, wait, worker } from "../../../db/test/drama-lab.ts";
import { SUPPLIERS, edgeEnv, openDouble, putFiles, store } from "../../../db/test/edge-lab.ts";
import { edgeHandlers, engine, openPurge, refusedAfter, seed } from "../../../db/test/purge-lab.ts";

/** A released drama with a cover, and where its picture lies now. */
async function covered() {
  const x = await seed();
  const [cover] = await rowsOf(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
     select owner_id, id, 'cover', 1, '{x}', 'm/' || id || '/cover', 'processing', encode(sha256(id::text::bytea), 'hex'), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{}'
     from app.dramas where id = $1 returning id`,
    [x.id],
  );
  await admin.query(
    `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
     select id, sha256, 'pass', 'test', 'test', 0 from app.media_assets where id = $1`,
    [cover.id],
  );
  await admin.query("update app.media_assets set state = 'ready' where id = $1", [cover.id]);
  await admin.query("update app.dramas set cover_id = $2 where id = $1", [x.id, cover.id]);
  const picture = async () => {
    const row = await rowOf(
      "select m.package from app.dramas d join app.media_assets m on m.id = d.cover_id where d.id = $1",
      [x.id],
    );
    return `c/${String(x.id)}/${String(row.package)}/720.jpg`;
  };
  await store.putJson(await picture(), "a picture");
  await putFiles(x);
  return { x, picture };
}

test("VD-215, VD-307 a cover leaves its open address with its drama and comes back under a new one", async () => {
  for (const supplier of SUPPLIERS) {
    const env = await edgeEnv(supplier);
    const edge = await openDouble(env);
    const { x, picture } = await covered();
    const seen = async (/** @type {string} */ key) => (await fetch(`${edge.url}/${key}`)).status;
    const old = await picture();
    assert.equal(await seen(old), 200, "no signature is asked for");
    for (const other of [old.replace("c/", "p/"), old.replace("jpg", "json"), `${old}/x.m4s`])
      assert.equal(await seen(other), 403, "only covers lie open");
    const stop = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
    const hold = "update app.dramas set held = $2 where id = $1";
    await admin.query(hold, [x.id, true]);
    await refusedAfter(async () => (await seen(old)) !== 200);
    const now = await picture();
    assert.notEqual(now, old);
    await refusedAfter(async () => (await store.list(now.replace("720.jpg", ""))).length === 1);
    assert.deepEqual(await store.list(old.replace("720.jpg", "")), []);
    await wait(200); // the purge itself comes after the move
    await stop();
    await admin.query(hold, [x.id, false]);
    assert.equal(await picture(), now, "coming back moves nothing");
    assert.equal(await seen(now), 200, "the drama has its cover again");
    await edge.close();
  }
});
