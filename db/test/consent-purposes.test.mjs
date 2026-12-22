// VD-718.02: for each purpose only a whole row with a yes lets something out.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import pg from "pg";
import { TASTE } from "../../apps/api/dist/src/drama/feed/taste.js";
import * as consent from "../../apps/worker/dist/src/safety/consent.js";
import { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { lab } from "./safety-kit.ts";
import { shift } from "./safety-worker.ts";

/** @typedef {"messages" | "suggestions" | "research" | "offers"} Purpose */
const db = await lab("purposes");
after(() => db.close());

/** A person with a phone who watched one drama. */
async function viewer() {
  const { id } = await db.person();
  const drama = await db.drama();
  const [phone] = await db.admin(
    `insert into app.devices (account_id, session_id, token_hash, token_sealed, key_id, zone)
     select $1, s.id, sha256(uuid_send($1)), 'x', '00000000', 'Asia/Kolkata' from app.sessions s where s.account_id = $1 returning id`,
    [id],
  );
  await db.admin(
    "insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq) values ($1, $2, 5000, true, extract(epoch from now()) * 1000)",
    [id, drama.episodes[0]],
  );
  return { id, device: String(phone?.id) };
}
/** What leaves or is used for one purpose at this moment. @param {{ id: string, device: string }} who */
function acts(who) {
  const sender = new TestSender();
  /** @type {import("../../apps/worker/dist/src/social/sender.js").PushMessage["data"]} */
  const data = { kind: "episode", drama_id: "d", episode_id: "e", title: "T", number: 6 };
  /** @param {Purpose} purpose */
  const push = async (purpose) => {
    sender.sent.length = 0;
    await shift(db).outbox.tx("safety.consent", async (c) => {
      const message = { device: who.device, address: "a", tag: "t", data };
      await sender.send(await consent.allowed(c, purpose, [message]));
    });
    return sender.sent.length;
  };
  /** How many dramas of his history the order of his feed reads, as the API asks for it. */
  const taste = async () => {
    const c = new pg.Client({ connectionString: db.urls.app_user });
    await c.connect();
    const bind = `select set_config('try.actor_id', $1, false), set_config('try.viewer_id', $1, false), set_config('try.session_epoch', '1', false)`;
    try {
      await c.query(bind, [who.id]);
      /** @type {import("pg").QueryResult<{ seen: string[] }>} */
      const { rows } = await c.query(TASTE, [who.id]);
      return rows[0]?.seen.length;
    } finally {
      await c.end();
    }
  };
  const ask = { account: who.id, purpose: /** @type {const} */ ("research") };
  const research = async () => Number(await consent.mayUse(shift(db).outbox, ask, () => 0));
  return {
    messages: () => push("messages"),
    offers: () => push("offers"),
    suggestions: taste,
    research,
  };
}
test("a row that is gone, a row with a hole and a lookup that fails: nothing is sent, nothing is used, 12 of 12", async () => {
  const say = `insert into app.consents (account_id, purpose, given, edition, locale, said_at) values ($1, $2, true, 1, 'hi', now())`;
  const holes = ["given", "edition", "locale", "said_at"];
  for (const column of holes)
    await db.admin(`alter table app.consents alter column ${column} drop not null`);
  await db.admin("alter table app.consents disable trigger consents_kept");
  const who = await viewer();
  let stopped = 0;
  for (const [purpose, act] of Object.entries(acts(who))) {
    assert.equal(await act(), 0, `${purpose}: no row is a no`);
    await db.admin(say, [who.id, purpose]);
    assert.equal(await act(), 1, `${purpose}: a yes is a yes`);
    for (const column of holes) {
      const at = "where account_id = $1 and purpose = $2";
      await db.admin(`update app.consents set ${column} = null ${at}`, [who.id, purpose]);
      assert.equal(await act(), 0, `${purpose}: a row without ${column} is a no`);
      await db.admin(`delete from app.consents ${at}`, [who.id, purpose]);
      await db.admin(say, [who.id, purpose]);
    }
    await db.admin("alter function app.may_use(uuid, text) rename to may_use_gone");
    // A send and a query end with the error; a single question answers no.
    const [failed] = await Promise.allSettled([act()]);
    assert.ok(
      failed.status === "rejected" || failed.value === 0,
      `${purpose}: a failed lookup is a no`,
    );
    await db.admin("alter function app.may_use_gone(uuid, text) rename to may_use");
    assert.equal(await act(), 1, `${purpose}: and it works again`);
    stopped += 3;
  }
  assert.equal(stopped, 12);
});
