// VD-510.10: accounts planted on a few phones move no public count, and a family on one phone counts whole.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { counting, crowd, leaveOut, publicNumber, story, times } from "./numbers-lab.ts";
import { World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
before(async () => {
  w = await World.open("likesring", "app.marks");
});
after(async () => {
  await w.close();
});
/** New accounts, each signed in on one of so many phones. @param {number} count @param {number} phones @param {string} name */
async function planted(count, phones, name) {
  const all = await Promise.all(times(count, () => w.person()));
  await w.admin.query(
    `update app.sessions set device_hash = sha256(convert_to($2 || x.n % $3::int, 'UTF8'))
       from unnest($1::uuid[]) with ordinality x(id, n) where account_id = x.id`,
    [all.map((who) => who.id), name, phones],
  );
  return all;
}
/** Those of these people who stand on the list. @param {string[]} ids @returns {Promise<string[]>} */
async function listed(ids) {
  const sql = "select account_id from app.left_out where reason = 'ring' and account_id = any ($1)";
  return (await w.admin.query(sql, [ids])).rows.map((row) => row.account_id);
}

test("VD-510.10 200 new accounts on 5 phones move the public count of a drama by less than one percent", async () => {
  const { episode } = await story(w);
  const honest = await crowd(w, { target: episode, kind: "like", size: 1000 });
  assert.equal(await publicNumber(w, episode), 1000);
  const ring = await planted(200, 5, "ring ");
  const like = (/** @type {Person} */ who) =>
    w.call(`PUT /api/v1/me/episodes/${episode}/like`, who);
  await Promise.all(ring.slice(0, 100).map(like));
  await leaveOut(w); // before each fold, as the loop does it
  assert.equal(await publicNumber(w, episode), 1005, "one account a phone counts");
  for (const who of ring.slice(100)) await like(who); // these stand on the list already
  assert.equal(await publicNumber(w, episode), 1005);
  const apart = "select count(*) n from app.marks where target_id = $1 and not counted";
  assert.equal(await w.count(apart, [episode]), 195, "each keeps his heart, apart from the count");
  const list = await listed(ring.map((who) => who.id));
  assert.equal(list.length, 195);
  assert.deepEqual(await listed(honest), []);
  assert.equal(await counting.recount(w.work), 0, "the recount leaves the same rows out");
  assert.equal(await publicNumber(w, episode), 1005);

  // Somebody who has a phone of his own comes off the list, and his like counts from then on.
  const [late = ""] = list;
  await w.admin.query(
    "insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at) values ($1, 1, sha256('own'), sha256('own phone'), now() + interval '1 day')",
    [late],
  );
  await leaveOut(w);
  assert.equal(await publicNumber(w, episode), 1006);
  assert.deepEqual(await listed([late]), []);
});

test("VD-510.10 a family of five on one phone counts whole", async () => {
  const { id } = await story(w);
  for (const who of await planted(5, 1, "one phone at home "))
    await w.call(`PUT /api/v1/me/dramas/${id}/follow`, who);
  await leaveOut(w);
  assert.equal(await publicNumber(w, id, "follows"), 5);
});
