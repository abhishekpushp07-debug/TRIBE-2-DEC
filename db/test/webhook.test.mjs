import assert from "node:assert/strict";
import { createHmac, hash, randomBytes, timingSafeEqual } from "node:crypto";
import { test } from "node:test";
import { verifyEvent, isVerified } from "../../apps/api/src/receipts/webhook.ts";

const now = 1_800_000_000;
const key = randomBytes(32);
const facts = { merchant: "store.1", eventId: "EV:09", kind: "purchase.new", ref: "R_1-2" };
const channel = "market";
const text = JSON.stringify({ event: facts, channel: "override", details: "गोपनीय" }, null, 1);
const bytes = Buffer.from(text);

/** @param {Uint8Array} raw @param {number} at */
function mac(raw, at) {
  return createHmac("sha256", key).update(String(at)).update(".").update(raw).digest();
}

/** @param {Uint8Array} raw @param {number} [at] */
function sign(raw, at = now) {
  return String(at) + "." + mac(raw, at).toString("hex");
}

/** @param {Uint8Array} raw @param {string} header */
function authenticate(raw, header) {
  if (!/^[0-9]{10}\.[a-f0-9]{64}$/u.test(header)) return false;
  const [stamp, tag] = header.split(".");
  if (stamp === undefined || tag === undefined) return false;
  const at = Number(stamp);
  return Math.abs(now - at) <= 300 && timingSafeEqual(mac(raw, at), Buffer.from(tag, "hex"));
}

/** @param {unknown} body */
function decode(body) {
  if (typeof body === "object" && body !== null && "event" in body) return body.event;
  return null;
}

const source = { channel, merchant: facts.merchant, authenticate, decode };

test("O signed bytes yield a frozen receipt with only scoped facts", () => {
  const event = verifyEvent(source, bytes, sign(bytes));
  assert.ok(event);
  assert.deepEqual(structuredClone(event), { channel, ...facts, digest: hash("sha256", bytes) });
  assert.throws(() => Reflect.construct(event.constructor, [Symbol(), facts]), {
    name: "TypeError",
    message: "Expected a verified event",
  });
  assert.ok(Object.isFrozen(event));
  assert.equal(isVerified(event), true);
  assert.equal(isVerified(Object.freeze(structuredClone(event))), false);
  assert.equal(isVerified(null), false);
  assert.equal(isVerified(Object.create(event)), false);
  const reordered = Buffer.from(JSON.stringify({ event: facts }));
  const other = verifyEvent(source, reordered, sign(reordered));
  assert.equal(other?.digest, hash("sha256", reordered));
  assert.notEqual(other.digest, event.digest);
});

test("O authenticity and freshness precede JSON and supplier decoding", () => {
  /** @type {string[]} */
  const calls = [];
  const watched = {
    ...source,
    /** @param {Uint8Array} raw @param {string} signature */
    authenticate(raw, signature) {
      calls.push("auth");
      return authenticate(raw, signature);
    },
    /** @param {unknown} body */
    decode(body) {
      calls.push("decode");
      return decode(body);
    },
  };
  for (const header of [sign(bytes, now - 301), sign(bytes, now + 301), sign(bytes.subarray(1))]) {
    assert.equal(verifyEvent(watched, bytes, header), null);
  }
  assert.deepEqual(calls, ["auth", "auth", "auth"]);
  assert.ok(verifyEvent(watched, bytes, sign(bytes, now - 300)));
  assert.deepEqual(calls.slice(3), ["auth", "decode"]);
});

test("O invalid headers and body sizes never reach authentication", () => {
  let count = 0;
  const watched = {
    ...source,
    authenticate() {
      count++;
      return true;
    },
    decode: () => facts,
  };
  for (const header of ["", " ", "a ", " a", "a\rb", "a\nb", "a\0", "a\t", "aह"]) {
    assert.equal(verifyEvent(watched, bytes, header), null);
  }
  assert.equal(verifyEvent(watched, new Uint8Array(), "signed"), null);
  const full = Buffer.from("1".padEnd(65_536));
  assert.equal(verifyEvent(watched, Buffer.concat([full, Buffer.from(" ")]), "signed"), null);
  assert.equal(count, 0);
  for (const body of [full.subarray(0, 1), full]) assert.ok(verifyEvent(watched, body, "signed"));
  assert.equal(count, 2);
});

test("O signed malformed JSON and invalid UTF-8 never reach decoding", () => {
  /** @type {string[]} */
  const calls = [];
  const watched = {
    ...source,
    /** @param {Uint8Array} raw @param {string} signature */
    authenticate(raw, signature) {
      calls.push("auth");
      return authenticate(raw, signature);
    },
    decode() {
      calls.push("decode");
      return facts;
    },
  };
  for (const raw of [Buffer.from("{"), Buffer.from("\uFEFF" + text), Buffer.from([34, 255, 34])]) {
    assert.equal(verifyEvent(watched, raw, sign(raw)), null);
  }
  assert.deepEqual(calls, ["auth", "auth", "auth"]);
});

test("O a mutable caller or authenticator cannot change the signed snapshot", () => {
  const input = Buffer.concat([Buffer.from("!"), bytes, Buffer.from("?")]).subarray(1, -1);
  const watched = {
    ...source,
    /** @param {Uint8Array} raw @param {string} signature */
    authenticate(raw, signature) {
      const valid = authenticate(raw, signature);
      input.fill(0);
      raw.fill(0);
      return valid;
    },
  };
  assert.deepEqual(structuredClone(verifyEvent(watched, input, sign(input))), {
    channel,
    ...facts,
    digest: hash("sha256", bytes),
  });
});

test("O merchant scope and all five identifiers are mandatory", () => {
  const header = sign(bytes);
  assert.equal(verifyEvent({ ...source, merchant: "store.2" }, bytes, header), null);
  for (const invalid of ["", "a".repeat(129), "a\n", "a/b", "é"]) {
    assert.equal(verifyEvent({ ...source, channel: invalid }, bytes, header), null);
    const badMerchant = {
      ...source,
      merchant: invalid,
      decode: () => ({ ...facts, merchant: invalid }),
    };
    assert.equal(verifyEvent(badMerchant, bytes, header), null);
  }
  for (const name of Object.keys(facts)) {
    for (const invalid of [null, 1, "", "a".repeat(129), " ", {}, []]) {
      const bad = { ...source, decode: () => ({ ...facts, [name]: invalid }) };
      assert.equal(verifyEvent(bad, bytes, header), null);
    }
  }
  const limit = "a".repeat(128);
  const max = {
    ...source,
    channel: limit,
    merchant: limit,
    decode: () => ({ merchant: limit, eventId: limit, kind: limit, ref: limit }),
  };
  assert.ok(verifyEvent(max, bytes, header));
});

test("O adapter failures and malformed facts fail closed", () => {
  const header = sign(bytes);
  const fail = () => {
    throw new Error("private adapter diagnostic");
  };
  assert.equal(verifyEvent({ ...source, authenticate: fail }, bytes, header), null);
  assert.equal(verifyEvent({ ...source, decode: fail }, bytes, header), null);
  let reads = 0;
  const getter = {
    ...facts,
    get ref() {
      reads++;
      return facts.ref;
    },
  };
  /** @type {unknown[]} */
  const invalid = [
    { ...facts, extra: "private" },
    undefined,
    null,
    0,
    Object.assign([], facts),
    Object.create(facts),
    getter,
    new Proxy(facts, {}),
  ];
  for (const result of invalid) {
    assert.equal(verifyEvent({ ...source, decode: () => result }, bytes, header), null);
  }
  assert.equal(reads, 0);
});
