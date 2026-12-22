// VD-603.02 (plan 08): an episode's own language and text; without one it is the drama's.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("spoken", startApi);
after(close);

/** No list names a drama without a cover. @param {string} id */
const cover = (id) =>
  s.seed(
    `with c as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       select owner_id, id, 'cover', 1, '{x}', 'k/' || id, 'ready', repeat('a', 64), repeat('c', 32), repeat('b', 64), '{"v":1}'
       from app.dramas where id = $1 returning id)
     update app.dramas set cover_id = c.id from c where dramas.id = $1`,
    [id],
  );
/** What each episode of the public page speaks, over both of its addresses; each keeps its own copy. @param {string} id */
const page = (id) => async () => {
  const whole = (await call(`GET /api/v1/public/dramas/${id}`)).body;
  const more = (await call(`GET /api/v1/public/dramas/${id}/episodes?after=0`)).body;
  assert.equal(whole.language, "hi");
  return [whole, more].map(({ episodes }) => episodes.map(({ language }) => language).join(" "));
};
/**
 * Public answers are copies of up to a few seconds, so this reads until the new one is there.
 * @template T @param {() => Promise<T>} read @param {T} wanted @param {number} [until] @returns {Promise<void>}
 */
async function becomes(read, wanted, until = Date.now() + 15_000) {
  const now = await read();
  if (isDeepStrictEqual(now, wanted)) return;
  assert.ok(Date.now() < until, JSON.stringify(now));
  await new Promise((resolve) => void setTimeout(resolve, 200));
  await becomes(read, wanted, until);
}

test("VD-603.02 episode 4 in Tamil inside a Hindi drama: page and search say so, and cleared it is Hindi again", async () => {
  const { account: as } = await creator(s, call);
  const { id } = await released(s, call, [as, 7]);
  await cover(id);
  const route = `/api/v1/dramas/${id}/episodes`;
  const four = (await call(`GET ${route}`, { as })).body.episodes[3];
  assert.ok(four);
  /** Does the search for Rang in this language find the drama? @param {string} language */
  const finds = async (language) => {
    const { dramas } = (await call(`GET /api/v1/public/search?q=rang&language=${language}`)).body;
    return dramas.some((drama) => drama.id === id);
  };
  const found = () => Promise.all(["hi", "ta"].map(finds));
  /** @param {number} match @param {object} body */
  const edit = (match, body) => call(`PATCH ${route}/${four.id}`, { as, match, body });
  const hindi = ["hi hi hi hi hi hi hi", "hi hi hi hi hi hi hi"];
  const tamil = ["hi hi hi ta hi hi hi", "hi hi hi ta hi hi hi"];
  assert.deepEqual(await page(id)(), hindi);
  await becomes(found, [true, false]);

  const set = await edit(four.revision, { language: "ta", synopsis: "Chennai mein" });
  assert.equal(set.status, 200, set.text);
  assert.deepEqual(
    [set.body.language, set.body.synopsis, set.body.revision],
    ["ta", "Chennai mein", four.revision + 1],
  );
  await becomes(page(id), tamil);
  await becomes(found, [true, true]);
  // The search row is written anew for a title too, and keeps the languages of its episodes.
  const drama = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
  const title = { as, match: drama.revision, body: { title: "Rang Mahal" } };
  assert.equal((await call(`PATCH /api/v1/dramas/${id}`, title)).status, 200);
  const words = "select words::text as word from app.search_dramas where drama_id = $1";
  assert.match((await s.seed(words, [id]))[0]?.word ?? "", /'#hi'.*'#ta'.*'mahal'/u);

  assert.equal((await edit(four.revision + 1, { language: "xx" })).status, 400);
  const cleared = await edit(four.revision + 1, { language: null });
  assert.deepEqual([cleared.status, cleared.body.language], [200, null]);
  await becomes(page(id), hindi);
  await becomes(found, [true, false]);
});

test("VD-603.02 a private episode's language is in no public answer, and the edge hears of a public one", async () => {
  const { account: as } = await creator(s, call);
  const { id, move } = await released(s, call, [as, 5]);
  const events = async () =>
    (
      await s.seed(
        "select from app.outbox_events where topic = 'page.changed' and subject_id = $1",
        [id],
      )
    ).length;
  await move("episodes/hide", { from: 5 });
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
  /** @param {number} number */
  const tamil = async (number) => {
    const { id: episode, revision } = list[number - 1] ?? {};
    const route = `PATCH /api/v1/dramas/${id}/episodes/${String(episode)}`;
    const before = await events();
    assert.equal(
      (await call(route, { as, match: revision ?? 0, body: { language: "ta" } })).status,
      200,
    );
    return (await events()) - before;
  };
  assert.equal(await tamil(5), 0, "hidden: no page changed");
  const search = (await call("GET /api/v1/public/search?q=rang&language=ta")).body.dramas;
  assert.ok(search.every((drama) => drama.id !== id));
  assert.equal(await tamil(1), 1);
  assert.equal((await call(`GET /api/v1/public/dramas/${id}`)).body.episodes[0]?.language, "ta");
});
