// VD-603.10 (plan 08): one save over 2 to 50 dramas: genre, comments, next drama or hiding, all of them or none.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { creator, draft, key, openApi, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("dramas", startApi);
after(close);

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @type {Account} */
let as;
/** @type {string[]} Forty public dramas of one creator, and one more as the next of them. */
let ids = [];
/** @type {string} */
let next;
before(async () => {
  as = (await creator(s, call)).account;
  const made = [];
  while (made.length < 41) made.push(await released(s, call, [as, 5]));
  [next = "", ...ids] = made.map(({ id }) => id);
});

/** @param {object} body @param {Account | undefined} [who] */
const save = (body, who = as, once = key()) =>
  call("POST /api/v1/dramas/save", { as: who, key: once, body });
/** @param {string} edit */
const undo = (edit) => call(`POST /api/v1/me/studio/edits/${edit}/undo`, { as, key: key() });
/** What such a save can change, and the revision, of each drama. */
const rows = async () =>
  (
    await s.seed(
      `select concat_ws('|', d.genres, d.next_drama_id, d.state, coalesce(r.closed, false), d.revision) as word
       from app.dramas d left join app.comment_rules r on r.drama_id = d.id where d.id = any($1::uuid[]) order by d.id`,
      [ids],
    )
  ).map(({ word }) => word);
/** The rows without their revision. @param {string[]} of */
const plain = (of) => of.map((row) => row.slice(0, row.lastIndexOf("|")));

const { length } = Array.from({ length: 40 });
for (const [set, to, wanted] of /** @type {const} */ ([
  ["genres", ["thriller", "crime"], "{thriller,crime}||published|f"],
  ["comments", "closed", "{family}||published|t"],
  ["next_drama_id", "next", "{family}|next|published|f"],
  ["state", "hidden", "{family}||hidden|f"],
]))
  test(`VD-603.10 40 dramas ticked: ${set} changes in all 40 with one call, and the undo brings all 40 back`, async () => {
    const was = await rows();
    const body = { ids, set, to: to === "next" ? next : to };
    const [once, expected] = [key(), wanted.replace("|next|", `|${next}|`).replace("||", "|")];
    const saved = await save(body, as, once);
    assert.equal(saved.status, 200, saved.text);
    assert.deepEqual(saved.body.dramas.map(({ id }) => id).toSorted(), ids.toSorted());
    assert.deepEqual(
      plain(await rows()),
      Array.from({ length }, () => expected),
    );
    const at = await rows();
    assert.equal((await save(body, as, once)).status, 200);
    assert.deepEqual(await rows(), at, "the same key changes nothing");
    const back = await undo(saved.body.undo?.id ?? "");
    assert.deepEqual([back.status, back.body.returned, back.body.changed], [200, 40, []]);
    assert.deepEqual(plain(await rows()), plain(was));
  });

test("VD-603.10 one held by staff or not public stops the save and is named; a foreign one is a 404 that names nothing", async () => {
  const was = await rows();
  const [third = "", fourth = ""] = ids.slice(2);
  await s.seed("update app.dramas set held = true where id = $1", [third]);
  const held = await save({ ids, set: "genres", to: ["comedy"] });
  assert.deepEqual([held.status, held.body.code], [409, "MOVE_REFUSED"]);
  assert.deepEqual(
    held.body.rows.map(({ id, title }) => [id, title]),
    [[third, "Rang"]],
  );
  await s.seed("update app.dramas set held = false where id = $1", [third]);
  const made = await draft(call, as);
  const mixed = await save({ ids: [...ids.slice(0, 5), made.id], set: "state", to: "hidden" });
  assert.deepEqual([mixed.status, mixed.body.rows.map(({ id }) => id)], [409, [made.id]]);
  assert.deepEqual(plain(await rows()), plain(was));

  const stranger = (await creator(s, call)).account;
  const theirs = (await draft(call, stranger)).id;
  const bare = (/** @type {string} */ text) => text.replace(/"correlationId":"[^"]+"/u, "");
  const [foreign, unknown, thief] = [
    await save({ ids: [fourth, theirs], set: "genres", to: ["comedy"] }),
    await save({ ids: [fourth, randomUUID()], set: "genres", to: ["comedy"] }),
    await save({ ids: ids.slice(0, 2), set: "state", to: "hidden" }, stranger),
  ];
  assert.deepEqual([foreign.status, thief.status], [404, 404]);
  assert.ok(!foreign.text.includes(theirs));
  assert.equal(bare(foreign.text), bare(unknown.text));
  const away = await save({ ids: ids.slice(0, 2), set: "next_drama_id", to: theirs });
  assert.deepEqual([away.status, away.text.includes(theirs)], [404, false]);
  assert.deepEqual(plain(await rows()), plain(was));
});

test("VD-603.10 a wrong form changes nothing: 1 or 51 dramas, one twice, no genre, itself as the next; signed out 401", async () => {
  const was = await rows();
  const [one = "", two = ""] = ids;
  const many = [...ids, ...Array.from({ length: 11 }, () => randomUUID())];
  for (const body of [
    { ids: [one], set: "genres", to: ["comedy"] },
    { ids: many, set: "genres", to: ["comedy"] },
    { ids: [one, one.toUpperCase()], set: "genres", to: ["comedy"] },
    { ids: [one, two], set: "genres", to: [] },
    { ids: [one, two], set: "state", to: "published" },
    { ids: [one, two], set: "next_drama_id", to: two },
    { ids: [one, two], set: "title", to: "x" },
  ])
    assert.equal((await save(body)).status, 400, JSON.stringify(body).slice(0, 120));
  const body = { ids: [one, two], set: "state", to: "hidden" };
  assert.equal((await call("POST /api/v1/dramas/save", { key: key(), body })).status, 401);
  const ended = await s.account();
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await save(body, ended)).status, 401);
  assert.deepEqual(await rows(), was);
});
