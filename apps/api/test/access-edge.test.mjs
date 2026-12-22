// VD-117.10 and VD-117.11 (plan 07): no byte of a locked episode without its pass, and no pass while the grants cannot be read.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FILES, get, putFiles, SUPPLIERS } from "../../../db/test/edge-lab.ts";
import { code, grant, granted, pass, sites } from "../../../db/test/play-lab.ts";
import {
  adminOf,
  ask,
  built,
  newAccount,
  newDrama,
  read,
  rowOf,
  rowsOf,
  wait,
} from "../../../db/test/drama-lab.ts";

/** @typedef {import("@tribe/fixtures").SeededAccount} Account */
/** @typedef {import("@tribe/fixtures").SeededDrama} Drama */
/** @typedef {import("../../../db/test/edge-lab.ts").Signed} Signed */
const maker = await newAccount();
/** A drama of one channel with its files at the edge. @param {number} released @returns {Promise<Drama>} */
async function show(released) {
  const drama = await newDrama(maker.id, { released });
  await putFiles(drama);
  await rowsOf(
    `insert into app.handles (handle, channel_id) select 'maker_of_all', id from app.channels
     where owner_id = $1 on conflict do nothing`,
    [maker.id],
  );
  return drama;
}
/** One character of the signature is another, wherever its supplier carries it. @param {string} text */
const spoil = (text) =>
  text.replace(/((?:Signature=|HS256-).{9})(.)/u, (_, before, one) =>
    [before, one === "a" ? "b" : "a"].join(""),
  );

/** Four passes that must open nothing of this drama. @param {(typeof sites)["bunny"]} site @param {Drama} drama @param {[Signed, Signed, Drama]} passes */
async function badPasses(site, drama, [right, foreign, other]) {
  const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
  const past = Math.floor(Date.now() / 1000) - 1;
  /** @type {Record<string, Signed>} */
  const bad = {
    none: { base: `${String(site.env.EDGE_BASE_URL)}/p/${drama.id}/`, query: "" },
    wrong: { base: foreign.base.replaceAll(other.id, drama.id), query: foreign.query },
    ended: openEdge(site.env)(`p/${drama.id}/`, past, "a".repeat(16)),
    changed: { base: spoil(right.base), query: spoil(right.query) },
  };
  assert.notDeepEqual(bad.changed, { base: right.base, query: right.query });
  return Object.entries(bad);
}

test("VD-117.10 every file of 20 locked episodes: 0 bytes with no, a wrong, an ended or a changed pass, all with the right one", async () => {
  const [drama, other] = [await show(25), await show(6)];
  const locked = drama.episodes.filter((e) => e.number > 5);
  const files = locked.flatMap((e) => FILES.map((file) => `${e.package}/${file}`));
  assert.equal(files.length, 120);
  for (const supplier of SUPPLIERS) {
    const site = sites[supplier];
    /** @param {Drama} of @returns {Promise<Signed>} */
    const passOf = async (of) => (await granted(site, of.id)).body.passes[0];
    const right = await passOf(drama);
    /** @param {Signed} signed */
    const all = (signed) => Promise.all(files.map((file) => get(signed, file)));
    for (const [kind, signed] of await badPasses(site, drama, [right, await passOf(other), other]))
      assert.deepEqual(
        [kind, ...new Set((await all(signed)).map(({ status, text }) => `${status} "${text}"`))],
        [kind, '403 ""'],
        supplier,
      );
    const texts = (await all(right)).map(({ status, text }) => `${status} ${text}`);
    assert.deepEqual(
      texts,
      files.map((file) => `200 ${file.replace("/", ":")}`), // what putFiles wrote
      supplier,
    );
  }
});

/** Twice as many holders as the process has connections ask for their pass and their list, again and again, until told to stop. @param {Drama} drama */
async function crowd(drama) {
  const holders = await Promise.all(Array.from({ length: 20 }, () => newAccount()));
  for (const who of holders) await grant(who, drama.id);
  const lines = [`POST /api/v1/dramas/${drama.id}/pass`, `GET /api/v1/dramas/${drama.id}/access`];
  return (/** @type {{ on: boolean }} */ running) =>
    Promise.all(
      holders.map(async (who) => {
        const said = [];
        while (running.on)
          for (const line of lines) {
            const answer = await ask(api, line, { who });
            assert.ok(Number(answer.headers.get("retry-after")) > 0, "a time to come back");
            said.push(`${answer.status} ${await code(answer)}`);
          }
        return said;
      }),
    );
}
const { api } = sites.cloudfront;
/** @param {{ status: number }[]} got */
const complete = (got) => got.every(({ status }) => status === 200);
/** How many of the first five of a page nobody has read yet play to their first segment. @param {Drama} drama */
async function started(drama) {
  const page = await ask(api, `GET /api/v1/public/dramas/${drama.id}`);
  if (page.status !== 200) return 0;
  const free = (await read(page)).episodes.slice(0, 5);
  const plays = await Promise.all(
    free.map(async (/** @type {any} */ { play }) => {
      const files = [String(play.file), "360/init.mp4", "360/000.m4s"];
      return Promise.all(files.map((file) => get(play, file)));
    }),
  );
  return plays.filter(complete).length;
}

test("VD-117.11 while the grants cannot be read: 503 for a moment, no pass signed, and 100 of 100 free plays start", async () => {
  const dramas = [];
  for (let i = 0; i < 20; i += 1) dramas.push(await show(6));
  const [first] = dramas;
  assert.ok(first);
  const askAgain = await crowd(first);
  const lock = await adminOf();
  await lock.query("begin");
  await lock.query("lock table app.grants in access exclusive mode");
  const running = { on: true };
  const asking = askAgain(running);
  let plays = 0;
  try {
    await wait(300);
    for (const drama of dramas) plays += await started(drama);
  } finally {
    running.on = false;
    await asking;
    await lock.query("rollback");
    await lock.end();
  }
  assert.equal(plays, 100);
  const said = (await asking).flat();
  assert.ok(said.length >= 40, `${said.length} calls were answered`);
  assert.deepEqual(new Set(said), new Set(["503 PLAYBACK_UNAVAILABLE", "503 DB_UNAVAILABLE"]));
  const noted = "select count(*)::int as n from app.passes where drama_id = $1";
  assert.deepEqual(await rowOf(noted, [first.id]), { n: 0 }, "no pass was signed");
  assert.equal((await granted(sites.cloudfront, first.id)).body.passes.length, 1, "it goes on");
  assert.equal((await pass(api, first.id, maker)).status, 200);
});
