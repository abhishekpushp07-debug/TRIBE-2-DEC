// VD-709.03: a claim on three of forty episodes. Those three are gone from the nine kinds of address; nothing else moves.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { claim, decide, named as handle, until } from "./claims-kit.ts";
import { edgeEnv, openDouble, store } from "./edge-lab.ts";
import { served } from "./safety-api.ts";
import { rowsOf } from "./safety-kit.ts";
import { edgeWorker } from "./safety-worker.ts";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const env = await edgeEnv("cloudfront");
await openDouble(env);
const { db, call, close } = await served("claimsedge", env);
after(close);
const work = edgeWorker(db, { env, store });
let minutes = 0;
/** Builds the lists anew, 11 minutes later on the worker's clock: a list changes every ten minutes at most. */
const build = () => {
  minutes += 11;
  const at = new Date(Date.now() + minutes * 60_000);
  return buildFeed({ pool: db.workers, worker: "w-1" }, at);
};
/** Five kinds of file: playlist, segment, captions, cover, seek preview. */
const KINDS = ["360/index.m3u8", "360/000.m4s", "captions/hi.vtt", "card.jpg", "strip.vtt"];

/** A cover for every drama: the feed and the search show none without. */
const COVERS = `with m as (
    insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select owner_id, id, 'cover', 1, '{x}', 'm/cover-' || id, 'ready', encode(sha256(id::text::bytea), 'hex'),
      replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{}' from app.dramas where cover_id is null returning id, drama_id)
  update app.dramas d set cover_id = m.id, title = 'Kesariya Aangan' from m where m.drama_id = d.id`;

/** A drama of forty episodes with files, somebody who holds it, and the pass he plays with. */
async function forty() {
  const d = await db.drama(40, 40);
  await handle(db, d);
  await db.admin(COVERS);
  const files =
    "select e.id, m.package from app.episodes e join app.media_assets m on m.id = e.media_id where e.drama_id = $1";
  for (const e of await db.admin(files, [d.id]))
    for (const kind of KINDS) await store.putJson(["p", d.id, e.package, kind].join("/"), kind);
  const who = await db.person();
  await db.admin(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', gen_random_uuid()::text)",
    [who.id, d.id],
  );
  const { body } = await call(`POST /dramas/${d.id}/pass`, {}, who);
  const [signed] = rowsOf(body.passes);
  const paths = rowsOf(body.episodes).map((e) => String(e.path));
  /** What the edge answers for the five files of every episode. */
  const edge = () =>
    Promise.all(
      paths.map((path) =>
        Promise.all(
          KINDS.map(async (kind) => {
            const r = await fetch(`${String(signed?.base)}${path}${kind}?${String(signed?.query)}`);
            await r.arrayBuffer();
            return r.status;
          }),
        ),
      ),
    );
  return { d, edge };
}
/** Every row of the catalogue but those of some episodes, as text. @param {string[]} but */
async function catalogue(but) {
  const sql = `select jsonb_agg(x order by x::text) as rows from (
      select to_jsonb(d) - 'updated_at' as x from app.dramas d union all select to_jsonb(c) - 'updated_at' from app.channels c
      union all select to_jsonb(e) - 'updated_at' from app.episodes e where e.id <> all ($1)
      union all select to_jsonb(m) - 'updated_at' from app.media_assets m where m.episode_id <> all ($1)
      union all select to_jsonb(g) from app.grants g) t`;
  return (await db.admin(sql, [but]))[0]?.rows;
}
/** Everything a guest can ask about the drama, page after page. @param {string} drama */
async function pages(drama) {
  const paths = [
    `/public/dramas/${drama}`,
    ...[0, 20, 39].map((after) => `/public/dramas/${drama}/episodes?after=${after}`),
    `/public/dramas/${drama}/next?after=6`,
    "/public/feed?language=hi",
    "/public/search?q=Kesariya",
  ];
  const all = await Promise.all(paths.map((path) => call(`GET ${path}`)));
  for (const [i, { status }] of all.entries()) assert.equal(status, 200, paths[i]);
  return all.map((r) => JSON.stringify(r.body));
}
/** Whether the drama is on its own page, in the feed and in the search. @param {string} drama */
async function onShow(drama) {
  const all = await pages(drama);
  return [0, -2, -1].map((at) => all.at(at)?.includes(drama));
}
/** The states of episodes 7 to 9, and those of the others. @template T @param {T[]} all */
const apart = (all) => ({
  claimed: all.filter((_, at) => at >= 6 && at <= 8),
  others: all.filter((_, at) => at < 6 || at > 8),
});
const REFUSED = [403, 404, 410];
const codes = async (/** @type {string} */ drama) =>
  (
    await db.admin(
      "select s.code, e.number from app.share_codes s join app.episodes e on e.id = s.episode_id where e.drama_id = $1 order by e.number",
      [drama],
    )
  ).map((s) => String(s.code));

test("VD-709.03 a claim on episodes 7 to 9 of forty: their pages say 410, their files are refused, no list names them; the other 37 play and no other row changes", async () => {
  const { d, edge } = await forty();
  const named = d.episodes.slice(6, 9);
  await build();
  const seen = (await pages(d.id)).join();
  for (const id of named) assert.ok(seen.includes(id));
  assert.deepEqual(new Set((await edge()).flat()), new Set([200]));
  const [before, shares] = [await catalogue(named), await codes(d.id)];
  assert.equal(shares.length, 40);

  await claim(db, named);
  for (const id of named) await decide(db, id, "remove");
  await work();
  const files = apart(await edge());
  assert.ok(files.claimed.flat().every((status) => REFUSED.includes(status)));
  assert.deepEqual(new Set(files.others.flat()), new Set([200]));
  await until(async () => (await call(`GET /public/s/${String(shares[8])}`)).status === 410);
  const links = apart(await Promise.all(shares.map((code) => call(`GET /public/s/${code}`))));
  for (const { status, body } of links.claimed)
    assert.deepEqual([status, body], [410, { ...body, reason: "legal" }]);
  assert.deepEqual(new Set(links.others.map((r) => r.status)), new Set([200]));
  await build();
  await until(async () => {
    const text = (await pages(d.id)).join();
    return !named.some((id) => text.includes(id));
  });
  assert.deepEqual(await onShow(d.id), [true, true, true]);
  assert.deepEqual(await catalogue(named), before);
});

test("VD-709.03 a claim on a whole drama takes its card and its search result too, and leaves every other drama", async () => {
  const [{ d: other }, { d, edge }] = [await forty(), await forty()];
  await build();
  await until(async () => (await onShow(d.id)).every(Boolean));
  await claim(db, [d.id], { kind: "drama" });
  await decide(db, d.id, "remove");
  await work();
  assert.ok((await edge()).flat().every((status) => REFUSED.includes(status)));
  await until(async () => (await call(`GET /public/dramas/${d.id}`)).status === 410);
  const { body } = await call(`GET /public/dramas/${d.id}`);
  assert.deepEqual([body.reason, body.channel], ["legal", undefined], "never what it was");
  const lists = async () => {
    const both = ["feed?language=hi", "search?q=Kesariya"].map((path) =>
      call(`GET /public/${path}`),
    );
    return (await Promise.all(both)).map((r) => JSON.stringify(r.body));
  };
  await until(async () => !(await lists()).join().includes(d.id));
  assert.ok((await lists()).every((text) => text.includes(other.id)));
});
