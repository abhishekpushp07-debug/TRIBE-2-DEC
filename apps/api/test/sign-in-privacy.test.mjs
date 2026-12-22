// VD-121.07 and VD-121.08: nobody learns whether a number has an account, and no table, event or log holds what was typed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { Identity } from "../dist/src/identity/api.js";
import { PEPPER, stage } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("privacy");
const { phone, owner, secrets, close, apis } = await stage(db, 1);
after(close);
const EACH = 100;
const keys = new Identity(PEPPER);
/** An account of this number, made without the hundred sign-ups. @param {string} number */
async function known(number) {
  const { key, hashes, sealed } = keys.number(number);
  await owner(
    `insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
       values ($1, $2, $3, '$argon2id$none', now(), '2026-12')`,
    [key, hashes[0], sealed],
  );
}
/** The answers of the four doors for one number, with the time of each. @param {string} [number] */
async function ask(number) {
  const from = phone(number);
  const help = { phone: from.phone, device: from.device, reason: "lost_number" };
  const doors = [
    () => from.start(),
    () => from.start("pin_reset"),
    () => from.enter("480913"),
    () => from.post("/api/v1/recovery-requests", help),
  ];
  const seen = [];
  for (const door of doors) {
    const started = performance.now();
    const { status, body } = await door();
    seen.push({
      ms: performance.now() - started,
      says: [status, body.code, body.title, body.state],
    });
  }
  return seen;
}
/** @param {number[]} list @param {number} part */
const at = (list, part) => list.toSorted((a, b) => a - b)[Math.floor(list.length * part)] ?? 0;

test("start, sign-in, new PIN and help answer 100 known and 100 unknown numbers alike", async () => {
  const numbers = Array.from({ length: EACH }, () => phone().phone);
  for (const number of numbers) await known(number);
  await ask();
  /** @type {Awaited<ReturnType<typeof ask>>[]} */
  const yes = [];
  /** @type {typeof yes} */
  const no = [];
  for (const number of numbers) {
    yes.push(await ask(number));
    no.push(await ask());
  }
  for (const [index, door] of ["start", "new PIN", "sign-in", "help"].entries()) {
    const says = new Set([...yes, ...no].map((seen) => JSON.stringify(seen[index]?.says)));
    assert.equal(says.size, 1, door);
    const ms = (/** @type {typeof yes} */ list) => list.map((seen) => seen[index]?.ms ?? 0);
    const line = (/** @type {typeof yes} */ list) => [at(ms(list), 0.5), at(ms(list), 0.95)];
    const [k, u] = [line(yes), line(no)];
    const shown = { known: k.map((n) => n.toFixed(1)), unknown: u.map((n) => n.toFixed(1)) };
    console.log(JSON.stringify({ evidence: "p50 and p95 ms", door, ...shown }));
    assert.ok(Math.abs((k[0] ?? 0) - (u[0] ?? 0)) < 3, door + " takes the same time");
  }
});

test("no number, PIN, code, device secret or token is in any table, event or log", async () => {
  const mine = phone();
  const [pin, next] = ["480913", "730264"];
  const { challengeId } = (await mine.start()).body;
  const code = await mine.codeOf(challengeId);
  await mine.verify(challengeId, code);
  const joined = await mine.signUp(challengeId, pin, { birthDate: "1971-03-29" });
  const { sessionToken, accessToken } = joined.body;
  await mine.enter(next);
  await mine.post("/api/v1/me/pin", { currentPin: pin, newPin: next }, sessionToken);
  await mine.post("/api/v1/auth/sign-in", { phone: mine.phone, pin });
  const planted = [
    ...secrets,
    mine.phone.slice(3),
    pin,
    next,
    "1971-03-29",
    sessionToken,
    accessToken,
  ];
  const root = join(import.meta.dirname, "../../..");
  const tables = execFileSync(
    "bash",
    [join(root, "scripts/pg-local.sh"), "pg_dump", "-a", "--inserts", "-d", db.name],
    { encoding: "utf8", maxBuffer: 2 ** 28 },
  );
  assert.ok(tables.includes(joined.body.accountId), "the copy holds this account");
  const logs = apis.flatMap((api) => api.logs).join("\n");
  assert.ok(logs.includes('"msg":"request"'));
  // Six digits also stand inside ids and times, so short values are looked for as whole words.
  const inside = (/** @type {string} */ text) =>
    planted.filter((value) => new RegExp(`(?<![\\w.-])${value}(?![\\w-])`, "u").test(text)).length;
  assert.deepEqual([inside(tables), inside(logs)], [0, 0]);
  assert.equal(new RegExp(`(?<![\\w.:-])${code}(?![\\w-])`, "u").test(logs), false);
});
