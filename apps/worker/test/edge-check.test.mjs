// VD-304: the check in front of every file at the edge. A pass opens one drama, every kind of file of it, and nothing else. No
// database is asked here: the addresses are signed by the API's own signer and the edge answers alone.
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { test } from "node:test";
import { checkSite, KINDS, number, soon, targetOf } from "../../../db/test/check-lab.ts";
import { built, wait } from "../../../db/test/drama-lab.ts";
import { get, store, SUPPLIERS } from "../../../db/test/edge-lab.ts";

/** @typedef {import("../../../db/test/check-lab.ts").CheckSite} Site */
/** @typedef {{ target: string, method?: string, headers?: Record<string, string> }} Asked */
const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
const SEGMENT = "360/000.m4s";
const sha = (/** @type {string | Buffer} */ bytes) =>
  createHash("sha256").update(bytes).digest("hex");
const counts = (/** @type {Site} */ { edge }) => [edge.stats.hits, edge.stats.reads];

test("VD-304.01 without a valid pass no byte of a locked episode: eight kinds of file, cold and warm, 16 of 16 give 403 at both suppliers", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await checkSite(supplier);
    /** @param {string} kind @param {number} held How many files the edge holds by now. */
    const refused = async (kind, held) => {
      const before = counts(s);
      assert.equal(before[1], held);
      const { status, body } = await s.ask(`/p/${s.drama}/${s.locked}/${kind}`);
      assert.deepEqual([body.length, counts(s)], [0, before], "not one byte, and nobody was asked");
      return status;
    };
    const codes = [];
    for (const kind of KINDS) codes.push(await refused(kind, 0));
    for (const [i, kind] of KINDS.entries()) {
      const good = await get(s.pass(), `${s.locked}/${kind}`);
      assert.deepEqual(good, { status: 200, text: `${s.locked}:${kind}` }, "a pass opens it");
      codes.push(await refused(kind, i + 1));
    }
    assert.deepEqual(codes, Array(16).fill(403), supplier);
  }
});

/** One query word of a CloudFront address. @param {string} target @param {string} name */
const word = (target, name) => new RegExp(`[?&]${name}=([^&]*)`, "u").exec(target)?.[1] ?? "";
/** The signer of somebody who has not the right key. @param {Site} s */
const thief = ({ env }) => {
  const pem = /** @type {const} */ ({ type: "pkcs8", format: "pem" });
  const rsa = () =>
    generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export(pem).toString();
  const key = env.EDGE_SUPPLIER === "bunny" ? "another-zone-key-for-tests" : rsa();
  return openEdge({ ...env, EDGE_SIGNING_KEY: key });
};
/** Addresses that are signed, but not for this file. @param {Site} s @returns {Record<string, string>} */
const wrongAddresses = (s) => {
  const file = `${s.locked}/${SEGMENT}`;
  const other = randomUUID();
  const elsewhere = targetOf(s.pass(soon(), number(), other), file);
  const next = targetOf(s.open(s.free), "?").replace("?", ""); // the folder of the free episode, open to all
  const free = (/** @type {string} */ path) =>
    next.replace(new RegExp(`${s.free}/(?=\\?|$)`, "u"), path);
  return {
    "a pass for another drama": elsewhere.replace(`/p/${other}/`, `/p/${s.drama}/`),
    "the free address of the next episode": free(file),
    "a playlist of the free episode that names the locked file": free(`${s.free}/../${file}`),
    "a pass that has ended": targetOf(s.pass(soon(-1)), file),
    "a pass signed with an old key": targetOf(thief(s)(`p/${s.drama}/`, soon(), number()), file),
    "a pass with another number": targetOf(s.pass(), file).replace(/(?<=v=)\w{16}/u, number()),
  };
};
/** Requests of another kind for this very file. @param {Site} s @returns {Record<string, Asked>} */
const wrongRequests = (s) => {
  const target = `/p/${s.drama}/${s.locked}/${SEGMENT}`;
  const good = targetOf(s.pass(), `${s.locked}/${SEGMENT}`);
  const past = targetOf(s.pass(soon(-1)), `${s.locked}/${SEGMENT}`);
  const range = "bytes=0-1";
  return {
    "a part of the file": { target, headers: { range } },
    "a part of the file with a pass that has ended": { target: past, headers: { range } },
    "whether the file has changed": { target, headers: { "if-none-match": "*" } },
    "the head of the file": { target, method: "HEAD" },
    "the methods of the file": { target, method: "OPTIONS" },
    "the methods of the file with a good pass": { target: good, method: "OPTIONS" },
    "a change of the file with a good pass": { target: good, method: "PUT" },
  };
};
/** What only CloudFront's form of an address lets a thief try. @param {Site} s @returns {Record<string, Asked>} */
const forged = (s) => {
  const target = `/p/${s.drama}/${s.locked}/${SEGMENT}`;
  const good = targetOf(s.pass(), `${s.locked}/${SEGMENT}`);
  const free = targetOf(s.open(s.free), SEGMENT);
  const words = ["Policy", "Signature", "Key-Pair-Id", "Hash-Algorithm"];
  const headers = { cookie: words.map((n) => `CloudFront-${n}=${word(good, n)}`).join("; ") };
  const other = word(targetOf(s.pass(), ""), "Policy");
  const signed = `Signature=${word(free, "Signature")}&Key-Pair-Id=${word(free, "Key-Pair-Id")}`;
  return {
    "a pass with the text of another one": { target: good.replace(word(good, "Policy"), other) },
    "a key that nobody knows": { target: good.replace(/(?<=Key-Pair-Id=)\w+/u, "K9OLDKEYGONE") },
    "a pass in the cookies": { target: `${target}?v=${word(good, "v")}`, headers },
    "a pass in the cookies and the text of another one in the address": {
      target: `${target}?v=${word(good, "v")}&Policy=${other}`,
      headers,
    },
    "a pass with a second text behind it": { target: `${good}&Policy=${other}` },
    "a pass with a second text in code": { target: `${good}&%50olicy=${other}` },
    "a free address in the older form": { target: `${target}?Expires=${soon()}&${signed}` },
  };
};

test("VD-304.01 no other way of asking opens it either: other drama, other episode, old key, changed address, part, head, cookie", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await checkSite(supplier);
    assert.equal((await get(s.pass(), `${s.locked}/${SEGMENT}`)).status, 200, "the edge holds it");
    const before = counts(s);
    const addresses = Object.entries(wrongAddresses(s)).map(([name, target]) => [name, { target }]);
    /** @type {Record<string, Asked>} */
    const asked = {
      ...Object.fromEntries(addresses),
      ...wrongRequests(s),
      ...(supplier === "cloudfront" ? forged(s) : {}),
    };
    for (const [name, { target, ...told }] of Object.entries(asked)) {
      const { status, body } = await s.ask(target, told);
      assert.deepEqual([status, body.length], [403, 0], `${supplier}: ${name}`);
    }
    assert.deepEqual(counts(s), before, supplier);
  }
});

test("VD-304.01 a pass opens every kind of file of its drama, a part of it too, and what a phone has already costs no bytes", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await checkSite(supplier);
    const pass = s.pass();
    for (const name of [s.free, s.locked])
      for (const kind of KINDS)
        assert.equal((await get(pass, `${name}/${kind}`)).text, `${name}:${kind}`, supplier);
    const target = targetOf(pass, `${s.locked}/${SEGMENT}`);
    const whole = await s.ask(target);
    const part = await s.ask(target, { headers: { range: "bytes=4-9" } });
    assert.deepEqual([part.status, String(part.body)], [206, s.locked.slice(4, 10)]);
    const tag = /^etag: (.+)$/imu.exec(whole.head)?.[1] ?? "none";
    const known = await s.ask(target, { headers: { "if-none-match": tag } });
    assert.deepEqual([known.status, known.body.length], [304, 0]);
    const head = await s.ask(target, { method: "HEAD" });
    assert.deepEqual([head.status, head.body.length], [200, 0]);
  }
});

test("VD-304.07 all viewers share one stored copy: 100 passes, 100 free addresses and 100 viewer values are 1 read and 299 hits", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await checkSite(supplier);
    const hundred = Array.from({ length: 100 }, (_, i) => i);
    const more = (/** @type {number} */ i) => (supplier === "bunny" ? "" : `&viewer=${i}`);
    const asked = [
      ...hundred.map(() => ({ target: targetOf(s.pass(), `${s.free}/${SEGMENT}`), headers: {} })),
      ...hundred.map((i) => ({
        target: targetOf(s.open(s.free, soon(600 + i)), SEGMENT),
        headers: {},
      })),
      ...hundred.map((i) => ({
        target: targetOf(s.open(s.free), SEGMENT) + more(i),
        headers: { cookie: `viewer=${i}`, "x-viewer": String(i), "user-agent": `phone ${i}` },
      })),
    ];
    assert.equal(new Set(asked.map((a) => JSON.stringify(a))).size, 300, "no two are the same");
    const got = await Promise.all(asked.map(({ target, headers }) => s.ask(target, { headers })));
    const right = got.filter((r) => r.status === 200 && String(r.body) === `${s.free}:${SEGMENT}`);
    assert.deepEqual([right.length, ...counts(s)], [300, 299, 1], supplier);
  }
});

test("VD-304.08 a file whose load began before the pass ended arrives whole, and the next one is refused", async () => {
  const s = await checkSite("cloudfront", { speed: 50_000 }); // 400 kbit/s
  const bytes = "0123456789abcdef".repeat(125_000); // 2 MB
  await store.putJson(`p/${s.drama}/${s.locked}/360/001.m4s`, bytes);
  const until = soon(2);
  const pass = s.pass(until);
  await wait(until * 1000 - 1000 - Date.now());
  const from = Date.now();
  const load = s.ask(targetOf(pass, `${s.locked}/360/001.m4s`));
  await wait(1500);
  const next = targetOf(pass, `${s.locked}/${SEGMENT}`);
  assert.equal((await s.ask(next)).status, 403, "the pass has ended");
  const { status, body } = await load;
  assert.deepEqual([status, body.length, sha(body)], [200, 2_000_000, sha(bytes)]);
  assert.ok(Date.now() - from > 39_000, "it took as long as 2 MB take at 400 kbit/s");
  assert.equal((await s.ask(next)).status, 403);
});
