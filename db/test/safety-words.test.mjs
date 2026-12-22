// VD-703, VD-704 with VD-105: what a page says about something that is away follows the rows that decide, also when the reason
// changes while it stays away. A hold tells nobody that something is being looked at.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, owned } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("words");
});
after(() => db.close());

/** A machine holds and never ends a channel (VD-708.02), so a removal is one that a restored database repeats.
 * @param {[kind: string, id: string]} target @param {string} effect @param {string} rule */
async function restrict(target, effect, rule) {
  const sql = "select app.restrict($1, $2, $3, $4, $5, null) as id";
  const source = effect === "hold" ? "match" : "restore";
  return String((await db.worker(sql, [...target, effect, source, rule]))[0]?.id);
}
/** @param {string} id */
const lift = (id) => db.worker("select app.lift($1, 'TEST')", [id]);
/** What a guest reads, or undefined. @param {string | undefined} id */
const word = async (id) =>
  (await db.as(null, "select reason from app.departures where id = $1", [id]))[0]?.reason;

test("a hold says unavailable, its decision says the rules or the law, and the end of both says nothing", async () => {
  const d = await db.drama();
  /** @type {[string, string][]} */
  const targets = [
    ["drama", d.id],
    ["episode", String(d.episodes[0])],
    ["channel", d.channel],
  ];
  for (const target of targets) {
    const [kind, id] = target;
    assert.equal(await word(id), undefined, kind);
    const hold = await restrict(target, "hold", "nudity");
    assert.equal(await word(id), "unavailable", kind);
    const ruled = await restrict(target, "removal", "nudity");
    await lift(hold);
    assert.equal(await word(id), "rules", kind);
    const ordered = await restrict(target, "removal", "court_order");
    assert.equal(await word(id), "legal", kind);
    await lift(ordered);
    assert.equal(await word(id), "rules", kind);
    await lift(ruled);
    assert.equal(await word(id), undefined, kind);
  }
});

test("a channel's reason is the reason of everything in it, and a drama's own comes first", async () => {
  const d = await db.drama();
  const own = await restrict(["drama", d.id], "removal", "court_order");
  const hold = await restrict(["channel", d.channel], "hold", "spam");
  assert.deepEqual([await word(d.channel), await word(d.id)], ["unavailable", "legal"]);
  await lift(own);
  assert.equal(await word(d.id), "unavailable");
  const ended = await restrict(["channel", d.channel], "removal", "channel_end");
  assert.deepEqual([await word(d.channel), await word(d.id)], ["rules", "rules"]);
  await lift(hold);
  await lift(ended);
  assert.deepEqual([await word(d.channel), await word(d.id)], [undefined, undefined]);
});

test("whoever leaves took their things along", async () => {
  const { d, owner } = await owned(db);
  await db.as(owner.id, "select app.delete_account(gen_random_uuid()::text)");
  assert.deepEqual([await word(d.channel), await word(d.id)], ["creator", "creator"]);
});
