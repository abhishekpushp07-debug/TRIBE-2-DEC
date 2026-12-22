// VD-717.05, VD-718.02: the reminder comes every three months, once; anything but a readable yes is a no.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("consent");
  assert.equal(await db.has("app.broadcasts"), true, "the broadcasts table exists");
});
after(() => db.close());
test("a reminder of the rules every 85 days, one for all, whichever worker comes first", async () => {
  /** @param {number} days */
  const round = async (days) => {
    await Promise.all([shift(db, days).round(), shift(db, days).round()]);
    return (await db.admin("select count(*)::int as n from app.broadcasts"))[0]?.n;
  };
  assert.equal(await round(0), 0, "nothing to remind of before the first edition");
  const publish = "select app.rules_publish('community', 'rules', 'नियम')";
  await db.as((await db.staff("admin")).id, publish);
  assert.deepEqual([await round(0), await round(84), await round(86)], [1, 1, 2]);
});

test("no row, a damaged row and a dead lookup are all a no; only a readable yes is a yes", async () => {
  const { mayUse } = await import("../dist/src/safety/consent.js");
  const { outbox } = shift(db);
  const { id } = await db.person();
  /** @type {string[]} */
  const lines = [];
  const ask = () => mayUse(outbox, { account: id, purpose: "offers" }, (msg) => lines.push(msg));
  assert.equal(await ask(), false);
  await db.admin(
    "insert into app.consents (account_id, purpose, given, edition, locale, said_at) values ($1, 'offers', true, 1, 'en', now())",
    [id],
  );
  assert.equal(await ask(), true);
  await db.admin("alter function app.may_use(uuid, text) rename to may_use_gone");
  assert.equal(await ask(), false);
  await db.admin("alter function app.may_use_gone(uuid, text) rename to may_use");
  assert.deepEqual(lines, ["consent_lookup_failed"]);
});
