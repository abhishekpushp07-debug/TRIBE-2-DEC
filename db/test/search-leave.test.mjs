// VD-418.09 (plan 07): the file a member asks for holds every search of his, and when he has left none is there any more.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { times } from "./feed-world.ts";
import { served } from "./safety-api.ts";
import { shift } from "./safety-worker.ts";
import { word } from "./search-titles.ts";
import { unzip } from "./unzip.ts";
import { turnMarks } from "../../apps/worker/dist/src/feed/trending-words.js";

const { db, api, call, close } = await served("searches_leave");
after(close);
const hundred = times(100, (n) => word(n * 3).roman);

/** A member of thirty days who typed these. @param {readonly string[]} words */
async function searcher(words) {
  const who = await db.person();
  const joined = "update app.accounts set created_at = now() - interval '30 days' where id = $1";
  await db.admin(joined, [who.id]);
  for (let from = 0; from < words.length; from += 50) {
    const searches = words
      .slice(from, from + 50)
      .map((one) => ({ word: one, ago: 0, empty: false }));
    const sent = await call("POST /me/searches", { language: "hi", searches }, who);
    assert.equal(sent.status, 200);
  }
  return who;
}
/** How many rows and marks there are of an account. @param {{ id: string }} who */
async function left({ id }) {
  const [row] = await db.admin(
    `select (select count(*) from app.searches where account_id = $1)::int as searches, (select count(*) from app.search_settings where account_id = $1)::int as settings,
       (select count(*) from app.search_marks where person = (select sha256(secret || convert_to($1::text, 'UTF8')) from app.search_secret))::int as marks`,
    [id],
  );
  return row;
}

test("VD-418.09 the export of a member holds 100 of his 100 searches and none of another's; after his erasure no row and no mark is left", async () => {
  const [a, b] = [
    await searcher(hundred),
    await searcher(hundred.map((typed) => `doosra ${typed}`)),
  ];
  await call("PUT /me/searches/settings", { months: 36 }, a);
  const asked = await call("POST /me/exports", null, a);
  await shift(db).round();
  const file = await fetch(`${api.url}/api/v1/me/exports/${String(asked.body.id)}/file`, {
    headers: { authorization: `Bearer ${a.token}` },
  });
  assert.equal(file.status, 200);
  const files = unzip(Buffer.from(await file.arrayBuffer()));
  /** @type {unknown} */
  const kept = JSON.parse(files.get("searches.json") ?? "[]");
  assert.ok(Array.isArray(kept));
  assert.deepEqual(kept.map((row) => String(row.word)).toSorted(), hundred.toSorted());
  assert.doesNotMatch([...files.values()].join(), /doosra/u);
  assert.deepEqual(await left(a), { searches: 100, settings: 1, marks: 100 });

  assert.equal((await call("POST /me/deletion", { confirm: true }, a)).status, 201);
  const day = 86_400_000;
  // Fourteen days in which he may come back; each day the worker drops the marks of the ninth day before.
  await turnMarks({ pool: db.workers, worker: "test-worker" }, new Date(Date.now() + 14 * day));
  await shift(db, 14.1).round();
  assert.deepEqual(await left(a), { searches: 0, settings: 0, marks: 0 });
  assert.equal((await left(b))?.searches, 100, "the other keeps his");
});
