// VD-302.04, 302.06, 303.05 and 303.06 with the plan's numbers: thousands of tries with free addresses and passes at both edge doubles.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mock, test } from "node:test";
import { creator, dramaA, dramaB, number, sites } from "../../../db/test/play-lab.ts";
import { get, KINDS, putFiles } from "../../../db/test/edge-lab.ts";
import { ask, built, HOUR, inLines, ms, newDrama, read, wait } from "../../../db/test/drama-lab.ts";

const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
const both = Object.values(sites);
/** @typedef {{ base: string, query: string }} Signed */
/** The same numbers in every run, so that a failure can be repeated. */
const random = { seed: 303 };
const chance = (/** @type {number} */ below) => {
  random.seed = (random.seed * 48_271) % 2_147_483_647;
  return random.seed % below;
};
const count = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => i);
/** What came back for each address: the statuses and the bodies, each kind once. @param {[Signed, string][]} tries */
async function answers(tries) {
  const [codes, bodies] = [new Set(), new Set()];
  await wait(100); // connections that grew old while thousands of addresses were signed are closed before one is used again
  await inLines(tries, async ([signed, path]) => {
    const { status, text } = await get(signed, path);
    codes.add(status);
    bodies.add(text);
  });
  return { codes: [...codes], bodies: [...bodies] };
}
const hex = () =>
  count(16)
    .map(() => chance(16).toString(16))
    .join("");
const soon = () => Math.floor(Date.now() / 1000) + 3600;

test("a free address asked for at 100 moments of a day lives 48 to 72 hours, and a page of 47 hours still plays all five", async () => {
  const play = await built("apps/api/dist/src/drama/playback/play.js");
  for (const { env } of both) {
    play.openPlay(env);
    const free = (/** @type {any} */ e) => play.freePlay(dramaA.id, e.package, "U");
    const now = Date.now();
    const lives = count(100).map((i) => {
      const at = now + (i * 24 * HOUR) / 100;
      mock.timers.enable({ apis: ["Date"], now: at });
      const life = (ms(free(dramaA.episodes[0]).expires_at) - at) / HOUR;
      mock.timers.reset();
      return life;
    });
    assert.ok(Math.min(...lives) >= 48 && Math.max(...lives) <= 72, `${Math.min(...lives)} hours`);
    /** @type {[Signed & { file: string }, string][]} */
    const page = dramaA.episodes
      .slice(0, 5)
      .map((/** @type {any} */ e) => [free(e), "master.m3u8"]);
    /** @type {[Signed, string][]} */
    const files = [];
    for (const [play] of page) for (const file of KINDS) files.push([play, file]);
    // A day at the edge and 23 hours on the phone.
    mock.timers.enable({ apis: ["Date"], now: now + 47 * HOUR });
    const late = await answers(files);
    mock.timers.reset();
    assert.deepEqual([late.codes, late.bodies.length], [[200], 5 * KINDS.length]);
  }
});

/** The free play of an episode, its own package, and three others: a locked one, one of another drama, and the drama itself. */
/** @typedef {{ play: any, own: string, locked: string, other: string, drama: string, i: number }} Aim */
/** Five ways to leave the folder that a free address is signed for. @param {Aim} aim @returns {[Signed, string]} */
function leaves({ play, own, locked, other, drama, i }) {
  const file = KINDS[i % KINDS.length] ?? "";
  // In the last place of the address only, or everywhere, the signed part included.
  const swap = (/** @type {string} */ from, /** @type {string} */ to, base = String(play.base)) => {
    const last = base.lastIndexOf(from);
    return i % 2 > 0
      ? base.replaceAll(from, to)
      : base.slice(0, last) + to + base.slice(last + from.length);
  };
  const { query } = play;
  const above = play.base.slice(0, -own.length - 1);
  /** @type {[Signed, string][]} */
  const ways = [
    [{ query, base: swap(own, locked) }, file],
    [{ query, base: swap(drama, String(dramaA.id), swap(own, other)) }, "master.m3u8"],
    [{ query, base: above }, i % 2 > 0 ? "" : `${locked}/master.m3u8`],
    [play, `%2e%2e/${locked}/${file}`],
    [{ query, base: swap(own, own.toUpperCase()) }, `master.m3u8%00${i}`],
  ];
  return ways[i % 5] ?? [play, ""];
}

test("1,000 tries with free addresses on locked episodes, other dramas, folders and changed paths: not one byte", async () => {
  const forty = await newDrama(creator.id, { released: 40 });
  await putFiles(forty);
  const packageOf = (/** @type {any} */ drama, /** @type {number} */ at) =>
    String(drama.episodes[at].package);
  /** @type {[Signed, string][]} */
  const tries = [];
  for (const { api } of both) {
    const next = await read(await ask(api, `GET /api/v1/public/dramas/${String(forty.id)}/next`));
    const plays = next.episodes.map((/** @type {any} */ e) => e.play);
    assert.deepEqual(
      (await answers(plays.map((/** @type {any} */ p) => [p, p.file]))).codes,
      [200],
    );
    for (const i of count(500)) {
      const [own, locked] = [packageOf(forty, i % 5), packageOf(forty, 5 + (i % 35))];
      const aim = {
        play: plays[i % 5],
        own,
        locked,
        other: packageOf(dramaA, i % 8),
        drama: String(forty.id),
        i,
      };
      // Written so that they stay inside the folder the address is signed for: our own check refuses them (VD-304.06).
      const dots = ["..%2f", "%2e%2e%2f", "/%2e%2e/", "..%5c"][i % 4] ?? "";
      tries.push(i % 6 === 5 ? [aim.play, `${dots}${locked}/master.m3u8`] : leaves(aim));
    }
  }
  assert.equal(tries.length, 1000);
  assert.deepEqual(await answers(tries), { codes: [403], bodies: [""] });
});

test("1,000 passes with their number changed, dropped or swapped: none opens anything", async () => {
  /** @type {[Signed, string][]} */
  const tries = [];
  for (const { env } of both) {
    const sign = openEdge(env);
    const file = `${String(dramaA.episodes[5].package)}/master.m3u8`;
    const passes = count(500).map(() => sign(`p/${String(dramaA.id)}/`, soon(), hex()));
    assert.deepEqual((await answers(passes.map((p) => [p, file]))).codes, [200]);
    for (const [i, one] of passes.entries()) {
      const [mine, next] = [String(number(one)), String(number(passes[(i + 1) % 500]))];
      const as = (/** @type {string | RegExp} */ a, /** @type {string} */ b) => ({
        base: one.base.replace(a, b),
        query: one.query.replace(a, b),
      });
      tries.push(
        [as(mine, hex()), file],
        [as(/&?v=[0-9a-f]{16}/u, ""), file],
        [as(mine, next), file],
      );
    }
  }
  assert.equal(tries.length, 3000);
  assert.deepEqual(await answers(tries), { codes: [403], bodies: [""] });
});

/** A signed address as one text, changed by `f`, and apart again. @param {Signed} s @param {(text: string) => string} f */
const changed = (s, f) => {
  const [base = "", query = ""] = f(`${s.base}?${s.query}`).split("?");
  return { base, query };
};
/** The policy of an address with a later end, under the old signature. */
const longer = (/** @type {string} */ text) =>
  text.replace(/Policy=([^&]+)/u, (_, /** @type {string} */ policy) => {
    const plain = policy.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/");
    const said = Buffer.from(plain, "base64").toString();
    const more = said.replace(/\d{10}/u, (time) => String(Number(time) + 7200));
    const coded = Buffer.from(more).toString("base64");
    return `Policy=${coded.replaceAll("+", "-").replaceAll("=", "_").replaceAll("/", "~")}`;
  });
const keyOf = (/** @type {string | undefined} */ supplier) =>
  supplier === "bunny"
    ? "another-zone-key"
    : String(
        generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({
          type: "pkcs8",
          format: "pem",
        }),
      );

const root = `p/${String(dramaA.id)}/`;
/** Eight ways to make a good pass bad: end, folder, number, key, signature, one that has ended, one of another key, one made up. */
/** @param {import("../../../db/test/edge-lab.ts").EdgeEnv} env @param {any} sign @returns {((s: Signed) => Signed)[]} */
const causesOf = (env, sign) => {
  const foreign = openEdge({ ...env, EDGE_SIGNING_KEY: keyOf(env.EDGE_SUPPLIER) });
  return [
    (s) =>
      changed(s, (t) =>
        longer(t.replace(/expires=(\d+)/u, (_, time) => `expires=${String(Number(time) + 7200)}`)),
      ),
    (s) => ({
      ...s,
      base: s.base.replace(
        new RegExp(`${String(dramaA.id)}(?!.*${String(dramaA.id)})`, "u"),
        String(dramaB.id),
      ),
    }),
    (s) => changed(s, (t) => t.replace(/v=[0-9a-f]{16}/u, `v=${hex()}`)),
    (s) =>
      changed(s, (t) =>
        t
          .replace(/Key-Pair-Id=[^&]+/u, "Key-Pair-Id=K2OTHER")
          .replace(/token_path=[^&/]+/u, "token_path=%2Fp%2F"),
      ),
    (s) =>
      changed(s, (t) =>
        t.replace(
          /((?:Signature|bcdn_token)=(?:HS256-)?)(.{30})/u,
          (_, name, part) => `${String(name)}${hex()}${String(part).slice(16)}`,
        ),
      ),
    () => sign(root, Math.floor(Date.now() / 1000) - 1 - chance(100_000), hex()),
    () => foreign(root, soon(), hex()),
    (s) => ({
      base: s.base.replace(/bcdn_token=[^/]+\//u, ""),
      query: `Policy=${hex()}&Signature=${hex()}&Key-Pair-Id=${hex()}`,
    }),
  ];
};

test("10,000 made-up, changed, ended and foreign passes on every kind of file: no byte, and one answer for every cause", async () => {
  /** @type {[Signed, string][]} */
  const tries = [];
  for (const { env } of both) {
    const sign = openEdge(env);
    const causes = causesOf(env, sign);
    for (const i of count(5000)) {
      const e = dramaA.episodes[5 + chance(3)];
      const file = `${String(e.package)}/${String(KINDS[chance(KINDS.length)])}`;
      const change = causes[i % causes.length] ?? ((s) => s);
      tries.push([change(sign(root, soon(), hex())), file]);
    }
  }
  assert.equal(tries.length, 10_000);
  assert.deepEqual(await answers(tries), { codes: [403], bodies: [""] });
  // Each of the eight causes at both suppliers, now with all that is said but the time.
  const said = tries
    .filter((_, i) => i % 5000 < 8)
    .map(async ([{ base, query }, path]) => {
      const r = await fetch(`${base}${path}?${query}`);
      const head = new Headers(r.headers);
      head.delete("date");
      return JSON.stringify([r.status, [...head], await r.text()]);
    });
  assert.equal(new Set(await Promise.all(said)).size, 1);
});
