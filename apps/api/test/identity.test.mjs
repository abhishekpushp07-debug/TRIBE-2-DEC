// VD-121: the hashes, the PIN rule, the two hashing slots and the hourly alarm, without a database.
import assert from "node:assert/strict";
import { argon2Sync, createHash, randomBytes, randomInt, scryptSync } from "node:crypto";
import { test } from "node:test";
import { deriveKey, loadConfig, seal, TestClock, unseal, unsealAny } from "@tribe/policy";
import { addressLimit, requestLimits } from "../dist/src/http.js";
import { HashSlots, Identity, isAdult, pinRefusal } from "../dist/src/identity/api.js";
import { COMMON_PINS } from "../dist/src/identity/common-pins.js";
import logger from "../dist/src/log.js";

const [pepper, other] = ["p".repeat(32), "q".repeat(32)];

test("a stored PIN opens only with its own PIN and the secret outside the database", async () => {
  const keys = new Identity(pepper);
  const stored = await keys.newPin("480913");
  assert.match(stored, /^\$argon2id\$v=19\$m=19456,t=2,p=1,keyid=1\$[\w-]{22}\$[\w-]{43}$/u);
  assert.equal(await keys.pinMatches("480913", stored), true);
  assert.equal(await keys.pinMatches("480914", stored), false);
  assert.equal(await new Identity(other).pinMatches("480913", stored), false);
  assert.equal(await keys.pinMatches("480913", "$argon2id$none"), false);
});

test("the stored PIN is Argon2id at 19 MiB and two passes, with the secret and a salt of its own", async () => {
  const keys = new Identity(pepper);
  const [stored, again] = [await keys.newPin("480913"), await keys.newPin("480913")];
  const [salt = "", hash] = stored.split("$").slice(4);
  // Made here with the numbers of the plan, so a cheaper hash under the same label is found.
  const made = argon2Sync("argon2id", {
    message: "480913",
    nonce: Buffer.from(salt, "base64url"),
    secret: deriveKey(pepper, "pin"),
    memory: 19 * 1024,
    passes: 2,
    parallelism: 1,
    tagLength: 32,
  });
  assert.equal(made.toString("base64url"), hash);
  const [otherSalt, otherHash] = again.split("$").slice(4);
  assert.ok(otherSalt !== salt && otherHash !== hash, "one PIN never looks the same twice");
});

test("a PIN check costs at most an eighth of scrypt with N = 2^17", async () => {
  const keys = new Identity(pepper);
  const stored = await keys.newPin("480913");
  // Processor time of this process, all its threads: what the work costs, whatever else the machine is doing.
  const time = async (/** @type {() => unknown} */ work, times = 8) => {
    const runs = [];
    for (let i = 0; i < times; i++) {
      const before = process.cpuUsage();
      await work();
      const { user, system } = process.cpuUsage(before);
      runs.push((user + system) / 1000);
    }
    return Math.min(...runs);
  };
  const argon = await time(() => keys.pinMatches("480913", stored));
  const cost = { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 };
  const scrypt = await time(() => scryptSync("480913", randomBytes(16), 32, cost), 3);
  const perSecond = { argon2id: (1000 / argon).toFixed(1), scrypt: (1000 / scrypt).toFixed(1) };
  console.log(JSON.stringify({ evidence: "PIN checks a second, one at a time", ...perSecond }));
  assert.ok(scrypt / argon >= 8, `only ${(scrypt / argon).toFixed(1)} times`);
});

test("a new secret signs, the older one still opens, and neither works without its number", async () => {
  const [before, both] = [new Identity(pepper), new Identity(`2:${other},1:${pepper}`)];
  const phone = "+919876543210";
  assert.deepEqual(both.number(phone).hashes[1], before.number(phone).hashes[0]);
  assert.equal(both.number(phone).key, 2);
  const stored = await before.newPin("480913");
  assert.equal(await both.pinMatches("480913", stored), true);
  assert.equal(both.isToday(stored), false);
  assert.equal(both.isToday(await both.newPin("480913")), true);
  assert.equal(both.phone(before.number(phone).sealed), phone);
  for (const wrong of ["short", `1:${pepper},1:${other}`, `0:${pepper}`]) {
    assert.throws(() => new Identity(wrong), { message: "Invalid AUTH_PEPPER" });
  }
});

test("a sealed value opens with its own secret and purpose, unchanged, and never looks the same twice", () => {
  const sealed = seal(pepper, "sms", "+919000000002");
  assert.equal(unseal(pepper, "sms", sealed), "+919000000002");
  assert.equal(unsealAny(`2:${other},1:${pepper}`, "sms", sealed), "+919000000002");
  assert.notEqual(seal(pepper, "sms", "+919000000002"), sealed);
  assert.throws(() => unsealAny(other, "sms", sealed));
  assert.throws(() => unseal(pepper, "phone", sealed));
  const changed = Buffer.from(sealed, "base64url");
  changed.writeUInt8(changed.readUInt8(30) ^ 1, 30);
  assert.throws(() => unseal(pepper, "sms", changed.toString("base64url")));
});

test("a long login shows who made it: a changed or foreign one is refused, also while the secret is replaced", () => {
  const before = new Identity(pepper);
  const [both, late] = [new Identity(`2:${other},1:${pepper}`), new Identity(`2:${other}`)];
  const token = before.newSession();
  assert.match(token, /^[\w-]{43}$/u);
  assert.notEqual(before.newSession(), token);
  const known = [before, both, late].map((one) => one.madeSession(token));
  assert.deepEqual(known, [true, true, false]);
  assert.equal(late.madeSession(both.newSession()), true, "a new one is made with today's secret");
  assert.equal(before.madeSession(randomBytes(32).toString("base64url")), false);
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  // The next letter in the last place changes two bits that belong to no byte.
  for (let at = 0; at < token.length; at++) {
    const letter = letters[(letters.indexOf(token.charAt(at)) + 1) % 64] ?? "";
    const changed = token.slice(0, at) + letter + token.slice(at + 1);
    assert.equal(before.madeSession(changed), false, changed);
  }
});

test("the first PINs anybody tries, the own number and the own birth date are refused", () => {
  const own = { phone: "+919305174862", birthDate: "1990-05-14" };
  const common = ["000000", "111111", "123456", "654321", "121212", "123123", "890123", "112233"];
  // No pattern covers these; people type them all the same.
  const typed = ["159753", "147258", "123654", "789456", "102030", "147852"];
  for (const pin of [...common, ...typed]) assert.equal(pinRefusal(pin, own), "common", pin);
  for (const pin of ["948623", "930517"]) assert.equal(pinRefusal(pin, own), "own_number", pin);
  for (const pin of ["140590", "900514", "051490", "199005", "141990"]) {
    assert.equal(pinRefusal(pin, own), "birth_date", pin);
  }
  // Twenty times the plan's thousand: with 1,000 alone chance moves the share by a third.
  const any = Array.from({ length: 20_000 }, () => String(randomInt(1_000_000)).padStart(6, "0"));
  const refused = any.filter((pin) => pinRefusal(pin, own) !== undefined).length;
  console.log(JSON.stringify({ evidence: "random PINs refused", refused, of: any.length }));
  assert.ok(refused < any.length / 100, `${String(refused)} of ${String(any.length)} refused`);
  assert.equal(pinRefusal("480913", own), undefined);
});

test("none of the 3,000 most used PINs of the source is taken", () => {
  const own = { phone: "+919305174862" };
  const pins = COMMON_PINS.trim().split(/\s/u);
  assert.equal(new Set(pins).size, 3000);
  // Of the source's file: its first 3,000 lines of six digits, unchanged and in their order.
  const lines = pins.map((pin) => pin + "\n").join("");
  const source = "128ff95285859c10758139f70a8ac6b6624f0e71f2ce41482a65dc25599dbeeb";
  assert.equal(createHash("sha256").update(lines).digest("hex"), source);
  assert.deepEqual(
    pins.filter((pin) => pinRefusal(pin, own) === undefined),
    [],
  );
});

test("eighteen starts on the birthday at midnight in India", () => {
  const at = (/** @type {string} */ time) => new Date(time);
  assert.equal(isAdult("2008-12-22", at("2026-12-21T18:29:59Z")), false);
  assert.equal(isAdult("2008-12-22", at("2026-12-21T18:30:00Z")), true);
  assert.equal(isAdult("2008-02-29", at("2026-02-28T12:00:00Z")), false);
  assert.equal(isAdult("2008-02-29", at("2026-03-01T12:00:00Z")), true);
});

test("two hashes run at once; the others wait up to a second, then nothing is done for them", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const slots = new HashSlots();
  /** @type {(() => void)[]} */
  const finish = [];
  const work = () =>
    slots.run(async () => {
      /** @type {PromiseWithResolvers<string>} */
      const hashing = Promise.withResolvers();
      finish.push(() => {
        hashing.resolve("hashed");
      });
      return hashing.promise;
    });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const [first, second, third, fourth] = [work(), work(), work(), work()];
  await settle();
  assert.equal(finish.length, 2);
  finish[0]?.();
  assert.equal(await first, "hashed");
  await settle();
  assert.equal(finish.length, 3, "the first in line takes the free slot");
  t.mock.timers.tick(1000);
  assert.equal(await fourth, undefined);
  finish[1]?.();
  finish[2]?.();
  assert.deepEqual(await Promise.all([second, third]), ["hashed", "hashed"]);
  const failing = slots.run(() => Promise.reject(new Error("synthetic")));
  await assert.rejects(failing, { message: "synthetic" });
  const after = [work(), work()];
  await settle();
  assert.equal(finish.length, 5, "a failure gives its slot back");
  finish[3]?.();
  finish[4]?.();
  await Promise.all(after);
});

test("five thousand people an hour behind one address, one in ten twice: one alarm, and nobody is refused", (t) => {
  const logged = t.mock.method(logger, "log", () => {
    // Kept in the mock's own list.
  });
  const clock = new TestClock("2026-12-22T00:00:00Z");
  const limits = requestLimits(loadConfig("api", { DATABASE_URL: "synthetic" }), clock);
  const guard = addressLimit(limits);
  let passed = 0;
  const request = { path: "/api/v1/auth/start", ip: "192.0.2.7", headers: {} };
  const next = () => {
    passed += 1;
  };
  for (let i = 0; i < 5500; i++) {
    Reflect.apply(guard, null, [request, {}, next]);
    clock.advance(3_600_000 / 5500);
  }
  assert.equal(passed, 5500);
  assert.deepEqual(
    logged.mock.calls.map((call) => call.arguments),
    [["address_alarm", { perHour: 3000 }]],
  );
});
