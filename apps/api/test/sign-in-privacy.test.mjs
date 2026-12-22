// VD-121.07 and VD-121.08: nobody learns whether a number has an account, and no table, event or log holds what was typed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { Identity } from "../dist/src/identity/api.js";
import { calm, PEPPER, stage } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("privacy");
// A fast machine asks for more than one round in a minute, which is more than one address may.
const { phone, owner, secrets, close, apis } = await stage(db, 1, {
  RATE_LIMIT_IP_PER_MIN: "100000",
});
after(close);
const EACH = 200;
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
/** @typedef {Awaited<ReturnType<typeof ask>>} Seen */
/** The time in the middle of all, and the one 95 of 100 stay under. @param {Seen[]} list @param {number} door */
function middleAndLate(list, door) {
  const sorted = list.map((seen) => seen[door]?.ms ?? 0).toSorted((a, b) => a - b);
  return [0.5, 0.95].map((part) => sorted[Math.floor(sorted.length * part)] ?? 0);
}
/** 200 known and 200 new numbers in turns, each first as often as second, so a change of the machine meets both alike. */
async function askAll() {
  const numbers = Array.from({ length: EACH }, () => phone().phone);
  for (const number of numbers) await known(number);
  /** @type {Seen[]} */
  const yes = [];
  /** @type {Seen[]} */
  const no = [];
  for (const [i, number] of numbers.entries()) {
    if (i % 2 === 0) yes.push(await ask(number));
    no.push(await ask());
    if (i % 2 === 1) yes.push(await ask(number));
  }
  return { yes, no };
}

test("start, sign-in, new PIN and help answer 200 known and 200 unknown numbers alike", async (t) => {
  await ask();
  const timed = calm(t);
  let apart = ["start", "new PIN", "sign-in", "help"];
  // Chance alone sets two lists of 200 a tenth apart now and then. What the code does differently comes back every time.
  for (let round = 0; round < 3 && apart.length > 0; round++) {
    const { yes, no } = await askAll();
    const differs = new Set();
    for (const [index, door] of ["start", "new PIN", "sign-in", "help"].entries()) {
      const says = new Set([...yes, ...no].map((seen) => JSON.stringify(seen[index]?.says)));
      assert.equal(says.size, 1, door);
      const [known, unknown] = [middleAndLate(yes, index), middleAndLate(no, index)];
      console.log(JSON.stringify({ evidence: "p50 and p95 ms", door, known, unknown, timed }));
      assert.ok(Math.abs((known[0] ?? 0) - (unknown[0] ?? 0)) < 3, door + " takes the same time");
      const gaps = known.map((one, i) => Math.abs(one / (unknown[i] ?? 0) - 1));
      if (timed && Math.max(...gaps) > 0.1) differs.add(door);
    }
    apart = apart.filter((door) => differs.has(door));
  }
  assert.deepEqual(apart, [], "p50 and p95 of these doors are over a tenth apart each time");
});

const [PIN, NEXT, THIRD] = ["480913", "730264", "915372"];
const BORN = "1971-03-29";
/** One phone on its way through every step. It keeps what was typed or handed out, and what each refusal said. */
function walker() {
  const mine = phone();
  const typed = [PIN, NEXT, THIRD, BORN, "x".repeat(43)];
  /** @type {string[]} */
  const refusals = [];
  /** @param {number} status @param {ReturnType<typeof mine.start>} call */
  const says = async (status, call) => {
    const reply = await call;
    assert.equal(reply.status, status, reply.text);
    if (status >= 400) refusals.push(reply.text);
    typed.push(...[reply.body.sessionToken, reply.body.accessToken].filter(Boolean));
    return reply.body;
  };
  /** A code asked for, entered wrong, right and once more. @param {string} purpose @param {string} [to] */
  const ask = async (purpose, to = mine.phone) => {
    await owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
    const { challengeId } = await says(202, mine.start(purpose, to));
    const code = await mine.codeOf(challengeId);
    typed.push(code);
    await says(400, mine.verify(challengeId, code === "000000" ? "000001" : "000000"));
    await says(200, mine.verify(challengeId, code));
    await says(410, mine.verify(challengeId, code));
    return challengeId;
  };
  return { mine, typed, refusals, says, ask };
}
/** @typedef {ReturnType<typeof walker>} Walker */

/** Joins, signs in, changes the PIN and renews the token. @param {Walker} walk */
async function join({ mine, says, ask }) {
  const challenge = await ask("sign_in");
  await says(400, mine.signUp(challenge, "111111"));
  const { sessionToken } = await says(201, mine.signUp(challenge, PIN, { birthDate: BORN }));
  await says(401, mine.enter(NEXT));
  await says(400, mine.post("/api/v1/auth/sign-in", { phone: mine.phone, pin: PIN }));
  const change = { currentPin: PIN, newPin: NEXT };
  await says(200, mine.post("/api/v1/me/pin", change, sessionToken));
  await says(401, mine.post("/api/v1/me/pin", change, sessionToken));
  await says(200, mine.post("/api/v1/auth/refresh", {}, sessionToken));
  await says(401, mine.post("/api/v1/auth/refresh", {}, "x".repeat(43)));
  return sessionToken;
}
/** Moves to a new number, forgets the PIN, asks for help and signs out. @param {Walker} walk @param {string} session */
async function move({ mine, says, ask }, session) {
  const number = phone().phone;
  const challengeId = await ask("new_number", number);
  for (const [status, currentPin] of /** @type {const} */ ([
    [401, PIN],
    [204, NEXT],
  ])) {
    await says(status, mine.post("/api/v1/me/number", { currentPin, challengeId }, session));
  }
  const reset = await ask("pin_reset", number);
  await says(400, mine.resetPin(reset, "123456"));
  for (let i = 0; i < 2; i++) await says(204, mine.resetPin(reset, THIRD));
  await says(401, mine.resetPin(reset, NEXT));
  const { accountId, sessionToken } = await says(200, mine.enterCode(reset, THIRD));
  const help = { phone: number, device: mine.device, reason: "lost_number" };
  await says(202, mine.post("/api/v1/recovery-requests", help));
  await says(200, mine.post("/api/v1/me/session/end", {}, sessionToken));
  await says(401, mine.post("/api/v1/auth/refresh", {}, sessionToken));
  return { accountId, number };
}

test("no number, PIN, code, device secret or token is in any table, event, log or refusal", async () => {
  const walk = walker();
  const { accountId, number } = await move(walk, await join(walk));
  const tables = execFileSync(
    "bash",
    [
      path.join(import.meta.dirname, "../../../scripts/pg-local.sh"),
      "pg_dump",
      "-a",
      "--inserts",
      "-d",
      db.name,
    ],
    { encoding: "utf8", maxBuffer: 2 ** 28 },
  );
  assert.ok(tables.includes(accountId), "the copy holds this account");
  const logs = apis.flatMap((api) => api.logs).join("\n");
  assert.ok(logs.includes('"msg":"request"'));
  // Six digits also stand inside ids and times, so short values are looked for as whole words.
  const found = [tables, logs, walk.refusals.join("\n")].map((text) =>
    [...secrets, ...walk.typed].filter((value) =>
      new RegExp(`(?<![\\w.-])${value}(?![\\w-])`, "u").test(text),
    ),
  );
  assert.deepEqual(found, [[], [], []]);
  const kept = "select phone_hash, phone_sealed from app.accounts where id = $1";
  const [row] = await owner(kept, [accountId]);
  const other = new Identity("another-synthetic-pepper-for-tests-0001");
  assert.deepEqual(row?.phone_hash, keys.number(number).hashes[0]);
  assert.notDeepEqual(row?.phone_hash, other.number(number).hashes[0], "a hash with a key");
  assert.equal(keys.phone(String(row?.phone_sealed)), number, "and the number sealed");
});
