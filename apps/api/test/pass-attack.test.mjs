// VD-303.06: 10,000 changed addresses on every kind of file at both suppliers. Not one opens a byte, and no refusal says why.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { Agent, request } from "node:http";
import { test } from "node:test";
import { dramaA, dramaB, granted, number, sites } from "../../../db/test/play-lab.ts";
import { FILES } from "../../../db/test/edge-lab.ts";
import { policyOf } from "../../../db/test/pass-phone.ts";
import { atEnd, built } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/edge-lab.ts").Signed} Signed */
/** @typedef {Awaited<ReturnType<typeof hand>>} Hand */
const TRIES = 10_000;
const now = Math.floor(Date.now() / 1000);

/** A small generator with a fixed seed (mulberry32): the same changes in every run. */
let state = 20_261_222;
const below = (/** @type {number} */ end) => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * end);
};
/** @type {<T>(list: readonly T[]) => T} */
const oneOf = (list) => {
  const one = list[below(list.length)];
  if (one === undefined) throw new Error("an empty list");
  return one;
};
/** A number as a pass carries it. */
const made = () => Array.from({ length: 16 }, () => below(16).toString(16)).join("");
/** One character becomes another. The last three of a signature are left alone: some of their bits stand for nothing. */
const flip = (/** @type {string} */ text) => {
  const at = below(text.length - 3);
  return text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1);
};

const agent = new Agent({ keepAlive: true, maxSockets: 24 });
atEnd(() => {
  agent.destroy();
  return Promise.resolve();
});
/** Asks for an address as it stands, without the clean-up of its path a browser does, and gives all of the answer but its date. */
/** @type {(address: string, headers?: Record<string, string>) => Promise<{ status: number, head: string, text: string }>} */
const ask = (address, headers = {}) =>
  new Promise((ok, no) => {
    const [, host = "", port, path] = /^http:\/\/([^:]+):(\d+)(\/.*)$/u.exec(address) ?? [];
    const asked = request({ host, port, path, headers, agent }, (res) => {
      const head = JSON.stringify({ ...res.headers, date: "" });
      let text = "";
      res.on("data", (part) => (text += String(part)));
      res.on("end", () => {
        ok({ status: res.statusCode ?? 0, head, text });
      });
    });
    asked.on("error", no);
    asked.end();
  });

/** A signed address with one text exchanged where it can be read. */
/** @type {(signed: Signed, from: string | RegExp, to: string | number) => Signed} */
const swap = ({ base, query }, from, to) => ({
  base: base.replace(from, () => String(to)),
  query: query.replace(from, () => String(to)),
});
/** The same inside what the signature covers. At CloudFront that is the policy, at Bunny the address itself. */
/** @type {(signed: Signed, from: string | number, to: string | number) => Signed} */
const say = (signed, from, to) => {
  const policy = policyOf(signed);
  if (!policy) return swap(signed, String(from), to);
  const text = policy.text.replace(String(from), () => String(to));
  const next = Buffer.from(text).toString("base64").replaceAll("+", "-").replaceAll("=", "_");
  return swap(signed, policy.coded, next.replaceAll("/", "~"));
};
const SIGNATURE = /(?<=Signature=|HS256-)[^&]+/u;
const FOLDER = /(?<=Policy=|token_path=)[^&]+/u;
/** One character of a part of the address is another one. */
const slip = (/** @type {Signed} */ signed, /** @type {RegExp} */ part) =>
  swap(signed, part, flip(part.exec(`${signed.base}?${signed.query}`)?.[0] ?? ""));
const signature = (/** @type {Signed} */ { base, query }) =>
  SIGNATURE.exec(`${base}?${query}`)?.[0] ?? "";

const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
const pem = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  }).privateKey;
const root = (/** @type {any} */ drama) => `p/${String(drama.id)}/`;
const LAST = { cloudfront: pem(), bunny: "the-zone-key-of-last-month" };
/** What one attacker holds at one supplier: two passes that work, and what once worked or never did. */
async function hand(/** @type {keyof typeof sites} */ name) {
  const { env } = sites[name];
  const [a, b] = [await granted(sites[name], dramaA.id), await granted(sites[name], dramaB.id)];
  /** @type {Signed & { expires_at: string }} */
  const good = a.body.passes[0];
  const until = Math.floor(new Date(good.expires_at).getTime() / 1000);
  const old = openEdge({ ...env, EDGE_SIGNING_KEY: LAST[name] });
  /** @type {{ other: Signed, late: Signed, old: Signed, free: Signed }} */
  const more = {
    other: b.body.passes[0],
    late: openEdge(env)(root(dramaA), now - 1, made()),
    old: old(root(dramaA), until, made()),
    free: openEdge(env)(`${root(dramaA)}${String(dramaA.episodes[0].package)}/`, until),
  };
  return { good, until, own: String(number(good)), ...more };
}
/** @type {[Hand[], Hand[]]} */
const teams = [[], []];
for (let i = 0; i < 25; i++) {
  teams[0].push(await hand("cloudfront"));
  teams[1].push(await hand("bunny"));
}
/** What both edges have done so far: files they touched, and requests they refused. */
const done = (/** @type {"hits" | "reads" | "refused"} */ what) =>
  sites.cloudfront.edge.stats[what] + sites.bunny.edge.stats[what];
const locked = `${String(dramaA.episodes[5].package)}/`;
const theirs = `${String(dramaB.episodes[5].package)}/`;
const [toA, toB] = [dramaA, dramaB].map((drama) => `/${root(drama)}`);
const at = (/** @type {Signed} */ { base, query }, /** @type {string} */ path) =>
  `${base}${path}${query === "" ? "" : `?${query}`}`;

/** Each cause and the ways to try it: a signed address, and the folder under it when it is not the locked one of drama A. */
/** @type {Record<string, ((h: Hand) => [Signed, string?])[]>} */
const causes = {
  expiry: [
    (h) => [h.late],
    (h) => [say(h.good, h.until, h.until + 1 + below(1e6))],
    (h) => [say(h.late, now - 1, now + 60 + below(1e6))],
  ],
  folder: [
    (h) => [swap(h.good, String(toA), String(toB)), theirs],
    (h) => [say(swap(h.good, String(toA), String(toB)), dramaA.id, dramaB.id), theirs],
    (h) => [say(h.good, dramaA.id, "*")],
    (h) => [slip(h.good, FOLDER)],
    (h) => [h.good, `../${String(dramaB.id)}/${theirs}`],
    (h) => [h.good, `%2e%2e/${String(dramaB.id)}/${theirs}`],
    (h) => [h.other, `../${String(dramaA.id)}/${locked}`],
  ],
  number: [
    (h) => [swap(h.good, h.own, made())],
    (h) => [swap(h.good, h.own, String(number(h.other)))],
    (h) => [say(swap(h.good, `v=${h.own}`, "v=0000000000000000"), h.own, "0000000000000000")],
    (h) => [swap(h.good, /&?v=[0-9a-f]{16}/u, "")],
    (h) => [swap(h.good, `v=${h.own}`, `v=${made()}&v=${h.own}`)],
    (h) => [swap(h.good, `v=${h.own}`, `V=${h.own}`)],
  ],
  "key id": [
    (h) => [h.old],
    (h) => [swap(h.good, /K2TESTKEY|HS256/u, oneOf(["K1TESTKEY", "HS512", "none", ""]))],
    (h) => [swap(h.good, /&Key-Pair-Id=K2TESTKEY|HS256-/u, "")],
  ],
  signature: [
    (h) => [slip(h.good, SIGNATURE)],
    (h) => [swap(h.good, SIGNATURE, signature(h.good).slice(0, below(40)))],
    (h) => [swap(h.good, SIGNATURE, signature(h.other))],
    (h) => [{ base: h.good.base.replace(/bcdn_token=[^/]+\//u, ""), query: "" }],
  ],
};

const firsts = teams.flatMap((team) => team.slice(0, 1));
/** Every file under passes as they are: from the edge's memory, once this has run. */
async function warm() {
  for (const { good, other } of firsts)
    for (const file of FILES) {
      const mine = await ask(at(good, locked + file));
      assert.deepEqual([mine.status, mine.text], [200, `${locked.slice(0, -1)}:${file}`]);
      assert.equal((await ask(at(other, theirs + file))).status, 200);
    }
}

test("VD-303.06 10,000 changes of expiry, folder, number, key id and signature open no byte, and each refusal is the same", async () => {
  await warm();
  const before = { files: done("hits") + done("reads"), refused: done("refused") };
  const names = Object.keys(causes);
  const tries = Array.from({ length: TRIES }, (_, i) => {
    const name = names[(i >> 1) % names.length] ?? "";
    const [signed, folder = locked] = oneOf(causes[name] ?? [])(oneOf(teams[i % 2] ?? []));
    const file = FILES[Math.floor(i / 10) % FILES.length] ?? "";
    return { name, address: at(signed, folder + file), part: below(3) === 0 };
  });
  const different = new Set(tries.map((t) => t.address)).size;
  assert.ok(different > TRIES / 2, `${different} different addresses`);
  /** @type {Map<string, string>} */
  const answers = new Map();
  await Promise.all(
    tries.map(async ({ name, address, part }) => {
      const { status, head, text } = await ask(address, part ? { range: "bytes=0-1" } : {});
      assert.deepEqual([status, text], [403, ""], name);
      answers.set(head, name);
    }),
  );
  assert.equal(answers.size, 1, `the refusals differ: ${JSON.stringify([...answers])}`);
  assert.equal(done("refused") - before.refused, TRIES);
  const files = done("hits") + done("reads");
  assert.equal(files, before.files, "for a refusal no edge even looks for the file");
  await warm();
});

test("VD-303.06 the address of a free episode reaches no locked file by its path, by a range or by a playlist that names one", async () => {
  await warm();
  const ways = [
    "../",
    "%2e%2e/",
    ".%2e/",
    "..%2f",
    "%2e%2e%2f",
    "..%5c",
    "./../",
    "x/../../",
    "/../",
    "..;/",
  ];
  const paths = [...ways, `../../${String(dramaA.id)}/`].flatMap((way) =>
    FILES.map((file) => way + locked + file),
  );
  for (const { free } of firsts) {
    assert.equal((await ask(at(free, "master.m3u8"))).status, 200, "it opens its own episode");
    for (const path of paths) {
      // As a player asks for a file that a playlist names, and as the path stands.
      const named = { ...free, base: new URL(path, free.base).href };
      for (const address of [at(named, ""), at(free, path)]) {
        const { status, text } = await ask(address, { range: "bytes=0-" });
        assert.deepEqual([[403, 404].includes(status), text], [true, ""], path);
      }
    }
  }
});
