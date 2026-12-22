// VD-108 (plan 07): the public page of a channel: what it holds, what it says of a channel that left, and its list and its
// number while the creator goes on working.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import {
  creator,
  draft,
  freshHandle as fresh,
  mover,
  openApi,
} from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("page", startApi);
after(close);

const PUBLIC = "/api/v1/public/channels";
/** @typedef {import("../../../db/test/drama-api.ts").Answer} Answer */
/** @param {string} handle @param {string} [after] */
const page = (handle, after = "") => call(`GET ${PUBLIC}/${handle}${after && `?after=${after}`}`);
/** Dramas put straight into the database, the newest first. @param {string} channel @param {string} state @param {number} count */
const plant = (channel, state, count) =>
  s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     select c.id, c.owner_id, 'D' || n, 'hi', '{family}', 'U', false, $2,
       case when $2 <> 'draft' then now() - (n / 7) * interval '1 hour' end
     from app.channels c, generate_series(1, $3::int) n where c.id = $1 returning id`,
    [channel, state, count],
  );
const suspend = "update app.channels set state = $2 where id = $1";
/** Everything of an answer but the second it was made in. @param {Answer} answer */
const whole = ({ status, headers, text }) => {
  const named = [...headers].filter(([name]) => name !== "date");
  return JSON.stringify({ status, headers: Object.fromEntries(named), text });
};

test("VD-108.01 seven members and no eighth: a new column of the database is in no answer and no error, and neither is the owner", async () => {
  const [open, shut] = [await creator(s, call), await creator(s, call)];
  await plant(open.channel.id, "published", 40);
  const marker = `marker-${fresh()}`;
  for (const table of ["channels", "handles", "dramas"])
    await s.seed(
      `alter table app.${table} add column secret_note text not null default '${marker}'`,
    );
  await s.asWorker(suspend, [shut.channel.id, "suspended"]);
  const first = await page(open.handle);
  const answers = [
    first,
    await page(open.handle, String(first.body.next)),
    await page(open.handle, "x"),
    await page(shut.handle),
    await page(fresh()),
    await page("a"),
  ];
  assert.deepEqual(
    answers.map((a) => a.status),
    [200, 200, 400, 410, 404, 404],
  );
  for (const { body } of answers.slice(0, 2)) {
    const seven = ["bio", "drama_count", "dramas", "handle", "id", "name", "next"];
    assert.deepEqual(Object.keys(body).toSorted(), seven);
    const card = "ai_made completed cover genres id language published_at rating title".split(" ");
    for (const drama of body.dramas) assert.deepEqual(Object.keys(drama).toSorted(), card);
  }
  for (const { text } of answers)
    for (const word of ["secret_note", marker, open.account.id, shut.account.id])
      assert.equal(text.includes(word), false, word);
});

test("VD-108.02 a channel that left gives its reason and no name; one never public and a handle nobody has are the same answer, headers and all", async () => {
  const [shut, closed] = [await creator(s, call), await creator(s, call)];
  await s.asWorker(suspend, [shut.channel.id, "suspended"]);
  await s.asWorker(suspend, [closed.channel.id, "closed"]);
  for (const [gone, reason] of /** @type {const} */ ([
    [shut, "rules"],
    [closed, "creator"],
  ])) {
    const { status, text, body } = await page(gone.handle);
    assert.deepEqual([status, body.reason], [410, reason]);
    for (const name of ["Rang Manch", "Short plays", gone.handle, gone.channel.id])
      assert.equal(text.includes(name), false, name);
  }
  const owner = await s.account();
  const never = [fresh(), fresh()];
  await s.seed(
    `with c as (insert into app.channels (owner_id, name, state) values ($1, 'Rang Manch', 'suspended') returning id)
     insert into app.handles (handle, channel_id, current) select h, id, h = $2[1] from c, unnest($2::text[]) h`,
    [owner.id, never],
  );
  const [first, ...others] = await Promise.all([...never, fresh(), "zz9"].map((one) => page(one)));
  assert.ok(first);
  assert.equal(first.status, 404);
  for (const other of others) assert.equal(whole(other), whole(first));
});

test("VD-108.03 500 dramas in pages of 30 while one goes out and one is hidden between the pages: what stayed is seen once", async () => {
  const { account: as, handle, channel } = await creator(s, call);
  const all = (await plant(channel.id, "published", 500)).map(({ id }) => id);
  const drafts = await plant(channel.id, "draft", 16);
  /** @type {string[]} */
  const seen = [];
  const hidden = new Set();
  let pages = 0;
  for (let next = ""; ; pages += 1) {
    const { status, text, body } = await page(handle, next);
    assert.equal(status, 200, text);
    seen.push(...body.dramas.map(({ id }) => id));
    if (body.next === null) break;
    next = body.next;
    await mover(call, as, drafts[pages]?.id ?? "")("release");
    // In turn one that was read already and one that is still to come.
    const spot =
      pages % 2 === 0 ? seen.at(-1 - pages) : all.filter((id) => !seen.includes(id)).at(pages);
    assert.ok(spot !== undefined && !hidden.has(spot));
    await mover(call, as, spot)("hide");
    hidden.add(spot);
  }
  assert.equal(pages, 16, "17 pages, a change of both kinds between any two");
  assert.equal(new Set(seen).size, seen.length, "0 repeats");
  const stayed = all.filter((id) => !hidden.has(id));
  assert.deepEqual(
    stayed.filter((id) => !seen.includes(id)),
    [],
    "0 gaps",
  );
  assert.equal(hidden.size, 16);
});

test("VD-108.04 6 public, 3 drafts and 2 held say 6 and nothing else; one more release says 7 within 60 s", async (t) => {
  const { account: as, handle, channel } = await creator(s, call);
  const [, , , , , , ...held] = await plant(channel.id, "published", 8);
  await s.seed("update app.dramas set held = true where id = any ($1)", [held.map(({ id }) => id)]);
  const [next] = [await draft(call, as), await draft(call, as), await draft(call, as)];
  const first = await page(handle);
  assert.deepEqual([first.body.drama_count, first.body.dramas.length], [6, 6]);
  assert.equal(first.body.next, null);
  const [wrong, other] = [await page(handle, "7"), await page(fresh(), "7")];
  assert.equal(wrong.status, 400);
  const own = /"correlationId":"[^"]*"/u;
  const same = other.text.replace(own, "");
  assert.equal(wrong.text.replace(own, ""), same, "the error is that of a handle nobody has");
  await mover(call, as, next.id)("release");
  const from = performance.now();
  const now = async () => (await page(handle)).body.drama_count;
  while ((await now()) !== 7) {
    assert.ok(performance.now() - from < 60_000, "7 within 60 s");
    await new Promise((ok) => setTimeout(ok, 100));
  }
  t.diagnostic(`7 after ${Math.round(performance.now() - from)} ms`);
});

test("VD-108.04 the cursor is the place of the last drama and counts nothing", async () => {
  const { account: as, handle, channel } = await creator(s, call);
  await plant(channel.id, "published", 31);
  await draft(call, as);
  const { body } = await page(handle);
  assert.equal(body.drama_count, 31);
  const last = body.dramas.at(-1)?.id;
  const place = await s.seed(
    "select (extract(epoch from published_at) * 1000000)::bigint || '.' || id as word from app.dramas where id = $1",
    [last],
  );
  assert.equal(body.next, only(place).word);
});
