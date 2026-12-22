// VD-709.02, VD-709.05, VD-709.10 and VD-709.13 through the API: what each side of a claim reads, and what it never reads.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { answerBody, claimBody, decide, order } from "../../../db/test/claims-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, api, call, close } = await served("claimsnotices");
after(close);
/** @typedef {import("../../../db/test/safety-kit.ts").Row} Row */
/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */

/** @param {unknown} value @returns {Row} */
const part = (value) => ({ ...Object(value) });
/** @param {Person} who */
const noticesOf = async (who) => rowsOf((await call("GET /me/notices", null, who)).body.items);
/** @param {Row[]} list @param {string} kind @returns {Row} */
const one = (list, kind) => part(list.find((n) => n.kind === kind));
/** What the holder of a ticket reads. @param {Row} ticket */
const stateOf = async ({ receipt, code }) =>
  (await call("POST /public/claims/state", { receipt, code })).body;

/** A claim on one thing of a new creator, removed by staff. @param {{ claimant?: object, whole?: boolean, at?: number, who?: Person }} [told] */
async function removed({ claimant, whole = false, at = 0, who } = {}) {
  const { d, owner } = await owned(db);
  const id = whole ? d.id : String(d.episodes[at]);
  const more = { kind: whole ? "drama" : "episode", ...(claimant ? { claimant } : {}) };
  const { body: ticket } = await call("POST /public/claims", claimBody([id], more), who ?? {});
  await decide(db, id, "remove");
  return { d, owner, id, ticket };
}
/** @param {Person} owner @param {object} [more] @param {Person} [who] */
async function answer(owner, more, who = owner) {
  const notice = one(await noticesOf(owner), "removed");
  return call(`POST /me/notices/${String(notice.id)}/counter`, answerBody(more), who);
}
/** Every row of every table, as a dump of the database would show it. */
async function dump() {
  const tables =
    "select format('app.%I', tablename) as name from pg_tables where schemaname = 'app'";
  let text = "";
  for (const { name } of await db.admin(tables)) {
    const [all] = await db.admin(`select string_agg(t::text, ' ') as text from ${String(name)} t`);
    text += String(all?.text);
  }
  return text;
}
/** @param {string} side @param {number} n */
const planted = (side, n) => ({
  name: `Planted ${side} ${n}`,
  address: `Planted Road ${side} ${n}`,
  email: `planted.${side}.${n}@example.invalid`,
});

test("VD-709.02 ten claims with planted contacts: neither side, no log and no readable cell of the database holds one", async () => {
  /** @type {string[]} */
  const [forCreators, forClaimants] = [[], []];
  for (let n = 0; n < 10; n++) {
    const who = n % 2 === 0 ? await db.person() : undefined;
    const x = await removed({ claimant: planted("claimant", n), ...(who ? { who } : {}) });
    const said = await answer(x.owner, {
      contact: planted("creator", n),
      signature: `Planted ${n}`,
    });
    assert.equal(said.status, 201);
    const standing = await call("GET /me/standing", null, x.owner);
    forCreators.push(JSON.stringify([await noticesOf(x.owner), standing.body, said.body]));
    const own = who ? await noticesOf(who) : [];
    forClaimants.push(JSON.stringify([x.ticket, await stateOf(x.ticket), own]));
  }
  assert.match(forClaimants.join(), /It is my own work/, "the words do reach the claimant");
  assert.doesNotMatch(forCreators.join(), /planted/iu);
  assert.doesNotMatch(forClaimants.join(), /planted/iu);
  assert.doesNotMatch(api.logs.join(), /planted/iu);
  const all = await dump();
  assert.match(all, /My film of 2024/u, "the dump has the claims");
  assert.doesNotMatch(all, /planted/iu);
  assert.doesNotMatch(all, new RegExp(Buffer.from("lanted").toString("hex"), "u"));
});

const LOCALES = { en: "en-IN", hi: "hi-IN" };
/** The day in India, as a notice writes it. @param {unknown} at @param {string} locale */
const day = (at, locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(
    new Date(String(at)),
  );
const ROW = `select c.receipt as number, t.target_kind as kind, t.target_id as id, array_remove(array[e.number], null) as episodes, t.return_at as back
  from app.claim_targets t join app.claims c on c.id = t.claim_id left join app.episodes e on e.id = t.target_id where c.receipt = $1`;
/** The same fields as a notice shows them. @param {Row} n */
const shownBy = (n) => ({
  number: part(n.claim).number,
  kind: n.targetKind,
  id: n.targetId,
  episodes: part(n.claim).episodes,
  back: part(n.claim).returnAt,
});

/** Both languages of a notice name the claim, the thing and the day of the row. @param {Row} notice @param {Row} row */
function agrees(notice, row) {
  assert.deepEqual(shownBy(notice), row);
  const whole =
    row.kind === "drama" ? "(drama|ड्रामा)" : `(episode|एपिसोड) ${String(row.episodes)}(?!\\d)`;
  for (const [language, locale] of Object.entries(LOCALES)) {
    const text = String(part(notice[language]).body);
    for (const fact of [row.number, day(row.back, locale)])
      assert.ok(text.includes(String(fact)), text);
    assert.match(text, new RegExp(whole, "u"));
  }
}
/** A member for every other claim; the rest are guests. @param {number} n */
const claimantOf = async (n) => (n % 2 === 0 ? { who: await db.person() } : {});

test("VD-709.05 ten claims, twenty notices in two languages: number, thing and day agree with the case row, and each says what its reader may do next", async () => {
  for (let n = 0; n < 10; n++) {
    const told = await claimantOf(n);
    const x = await removed({ at: n % 6, whole: n > 7, ...told });
    const [saved] = await db.admin(ROW, [x.ticket.receipt]);
    const row = { ...saved, back: new Date(Number(saved?.back)).toISOString() };
    const creator = one(await noticesOf(x.owner), "removed");
    const claimant = one(rowsOf((await stateOf(x.ticket)).notices), "your_claim_removed");
    if (told.who) agrees(one(await noticesOf(told.who), "your_claim_removed"), row);
    agrees(creator, row);
    agrees(claimant, row);
    assert.deepEqual([creator.canCounter, creator.appeal], [true, "possible"]);
    assert.match(String(part(creator.en).body), /answer here.*appeal/u);
    assert.match(String(part(claimant.en).body), /court order.*take your claim back/u);
  }
  const { receipt } = (await removed()).ticket;
  const wrong = await call("POST /public/claims/state", { receipt, code: "0000000000" });
  assert.equal(wrong.status, 404);
});

/** Every part of the answer has to be there; then it goes in once. @param {Person} owner */
async function answersOnce(owner) {
  for (const gap of ["text", "signature", "accurate"])
    assert.equal((await answer(owner, { [gap]: undefined })).status, 400, gap);
  assert.equal((await answer(owner)).status, 201);
  assert.equal((await answer(owner)).status, 409, "one answer");
}

test("VD-709.10 ten creators answer from their notice with reason, proof and signature: ten claimants read it at once under the same number; a stranger finds nothing", async () => {
  const [stranger, staff] = [await db.person(), await db.staff("reviewer")];
  for (let n = 0; n < 10; n++) {
    const told = await claimantOf(n);
    const x = await removed(told);
    assert.equal((await answer(x.owner, {}, stranger)).status, 404);
    await answersOnce(x.owner);
    const state = await stateOf(x.ticket);
    const [target] = rowsOf(state.targets);
    assert.equal(target?.counter, "It is my own work");
    for (const list of [rowsOf(state.notices), ...(told.who ? [await noticesOf(told.who)] : [])]) {
      const notice = one(list, "your_claim_answered");
      assert.equal(part(notice.claim).number, x.ticket.receipt);
      assert.match(String(part(notice.hi).body), new RegExp(String(x.ticket.receipt), "u"));
      const wait = Date.parse(String(notice.createdAt)) - Date.parse(String(target.counteredAt));
      assert.ok(Math.abs(wait) < 5 * 60_000);
    }
    const [c] = await db.admin("select id from app.cases where target_id = $1", [x.id]);
    const file = (await call(`GET /staff/cases/${String(c?.id)}`, null, staff)).body;
    const said = String(part(rowsOf(file.claims)[0]).answer);
    assert.match(said, /Other Street.*raw-files.*Other Person/su, "the staff read all of it");
  }
});

test("VD-709.13 the day of an order is told to both sides in both languages", async () => {
  const [who, senior] = [await db.person(), await db.staff("senior")];
  const x = await removed({ who });
  const receivedAt = new Date(Date.now() - 3_600_000);
  await order(db, senior.id, { id: x.id, receivedAt });
  const creator = one(await noticesOf(x.owner), "claim_order");
  const claimant = one(await noticesOf(who), "your_claim_order");
  for (const notice of [creator, claimant]) {
    assert.equal(part(notice.claim).courtAt, receivedAt.toISOString());
    for (const [language, locale] of Object.entries(LOCALES)) {
      const text = String(part(notice[language]).body);
      assert.ok(text.includes(day(receivedAt, locale)), text);
      assert.ok(text.includes(String(x.ticket.receipt)), text);
    }
  }
});

test("VD-709.05 a stranger with a hundred claims never pushes a removal out of the creator's list, and no sentence has a gap", async () => {
  const x = await removed();
  const flood = `select app.file_claim(jsonb_build_object('receipt', 'R' || lpad(n::text, 16, '0'), 'key', 'flood-key-' || n, 'hash', repeat('a', 64),
    'kind', 'episode', 'ids', jsonb_build_array($1::text), 'work', 'film', 'proof', 'proof'), '\\x00', '\\x01', '{}') from generate_series(1, 110) n`;
  await db.as(null, flood, [x.d.episodes[1]]);
  const list = await noticesOf(x.owner);
  assert.equal(list.filter((n) => n.kind === "claimed").length, 50);
  assert.ok(list.some((n) => n.kind === "removed"));
  const kinds = new Set();
  for (const n of [...list, ...rowsOf((await stateOf(x.ticket)).notices)]) {
    kinds.add(n.kind);
    for (const language of ["en", "hi"]) {
      const { title, body } = part(n[language]);
      assert.doesNotMatch(
        `${String(title)} ${String(body)}`,
        /[{}]|undefined|null|Invalid|\s\.|\s\s/u,
      );
    }
  }
  assert.deepEqual([...kinds].sort(), ["claimed", "removed", "warning", "your_claim_removed"]);
});
