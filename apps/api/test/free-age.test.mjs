// VD-302: the age step is one call for each device. After it the edge hands out the free episodes of UA16 dramas by itself.
import assert from "node:assert/strict";
import { test } from "node:test";
import { targetOf } from "../../../db/test/check-lab.ts";
import { openLine } from "../../../db/test/cut-lab.ts";
import { HOUR, ask, boot, built, links, read, refusal, wait } from "../../../db/test/drama-lab.ts";
import { edgeEnv, get, number, store, SUPPLIERS } from "../../../db/test/edge-lab.ts";
import {
  FIVE,
  agePass,
  calls,
  freeSite,
  grown,
  manyOnShow,
  onShow,
  page,
  phone,
  playedWith,
  playing,
  raw,
} from "../../../db/test/free-lab.ts";

/** @typedef {import("../../../db/test/free-lab.ts").Drama} Drama */
/** @typedef {import("../../../db/test/free-lab.ts").AgePass} AgePass */

const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
/** @type {{ OPERATIONS: any[] }} */
const { OPERATIONS } = await built("apps/api/dist/src/openapi.js");
const ADULT = { rating: "UA16", released: 7 };
const LIMITS = { RATE_LIMIT_IP_PER_MIN: "100000" };

test("VD-302.09 one age step, then 5 episodes of 3 UA16 dramas from the edge: 1 API call in all", async () => {
  const dramas = await manyOnShow(3, ADULT);
  for (const supplier of SUPPLIERS) {
    const { api, edge } = await freeSite(supplier, LIMITS);
    const first = await agePass(api);
    for (const drama of dramas) {
      await page(edge, `dramas/${drama.id}`);
      assert.deepEqual(await playedWith(first, drama), FIVE); // the pages are at the edge now
    }
    await wait(200);
    const before = calls(api);
    const guest = await agePass(api);
    for (const drama of dramas) {
      assert.equal((await page(edge, `dramas/${drama.id}`)).age_step, true);
      assert.deepEqual(await playedWith(guest, drama), FIVE);
    }
    await wait(200);
    assert.equal(calls(api) - before, 1);
    assert.equal((await phone(api)).age_pass, null, "no step, no age pass");
  }
});

/** A pass `count` times, each with one other character of what signs it changed. @param {AgePass} pass @param {number} count */
function forged(pass, count) {
  const signed = pass.query === "" ? pass.base : pass.query;
  const from = signed.search(/(?:Signature=|HS256-)/u) + 10;
  return Array.from({ length: count }, (_, i) => {
    const other = signed[from + i] === "A" ? "B" : "A";
    const text = [signed.slice(0, from + i), other, signed.slice(from + i + 1)].join("");
    return pass.query === "" ? { base: text, query: "" } : { base: pass.base, query: text };
  });
}
test("VD-302.09 without an age pass, with a forged one and with an ended one the edge says 403", async (t) => {
  const [drama, plain] = [await onShow(ADULT), await onShow()];
  const { EDGE_SIGNING_KEY: other } = await edgeEnv("cloudfront");
  const keys = { cloudfront: other, bunny: "the-key-of-another-zone" };
  for (const supplier of SUPPLIERS) {
    const { env, api, edge } = await freeSite(supplier, LIMITS);
    const pass = await agePass(api);
    assert.deepEqual(await playedWith(pass, drama), FIVE);
    const free = (await page(edge, `dramas/${plain.id}`)).episodes[0]?.play;
    const folder = `${edge.url}/api/v1/grown/`;
    const sign = openEdge({ ...env, EDGE_SIGNING_KEY: keys[supplier] });
    const hour = Math.floor(Date.now() / 1000) + 3600;
    const wrong = [
      { base: folder, query: "" },
      { base: folder, query: String(free?.query) },
      sign("api/v1/grown/", hour, "a".repeat(16)),
      openEdge(env)("api/v1/grown/", hour), // our key, but no number: that is no pass
      ...forged(pass, 100),
    ];
    for (const [i, one] of wrong.entries())
      assert.equal((await grown(one, drama)).status, 403, `try ${i}`);
    // It opens the pages and no file.
    const files = pass.base.replace("/api/v1/grown/", `/p/${drama.id}/`);
    const file = `${String(drama.episodes[0]?.package)}/master.m3u8`;
    assert.equal((await get({ base: files, query: pass.query }, file)).status, 403);
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(pass.expires_at) - 1000 });
    assert.equal((await grown(pass, drama)).status, 200);
    t.mock.timers.setTime(Date.parse(pass.expires_at));
    assert.equal((await grown(pass, drama)).status, 403, "ended");
    t.mock.timers.reset();
  }
});

test("VD-302.09 a page behind the age pass has one plain path: 14 other ways to write it are refused, and nobody asks the API", async () => {
  const drama = await onShow(ADULT);
  const at = `dramas/${drama.id}/0`;
  const others = [`${at}/`, `${at}/x`, `${at}.json`, `${at}%00`, `${at}000`, `/${at}`, `./${at}`];
  others.push(`x/../${at}`, at.toUpperCase(), at.replace("/", "%2f"), at.slice(0, -2), at.slice(1));
  others.push("", "dramas/");
  for (const supplier of SUPPLIERS) {
    const { api, edge } = await freeSite(supplier, LIMITS);
    const pass = await agePass(api);
    assert.deepEqual(await playedWith(pass, drama), FIVE);
    const before = calls(api);
    for (const path of others) {
      const refused = { status: 403, bytes: 0 };
      assert.deepEqual(await raw(edge.url, targetOf(pass, path)), refused, `${supplier}: ${path}`);
    }
    await wait(200);
    assert.equal(calls(api), before, supplier);
  }
});

test("VD-302.09 the API gives these pages to the edge alone, and gives no age pass while they share no key", async () => {
  const drama = await onShow(ADULT);
  const { env, api } = await freeSite("cloudfront", LIMITS);
  const path = `/api/v1/grown/dramas/${drama.id}/0`;
  const key = env.EDGE_ORIGIN_KEY;
  const from = (/** @type {string} */ address, /** @type {string} */ given, at = api) =>
    ask(at, `GET ${address}`, { headers: { "x-edge-key": given } });
  assert.equal((await from(path, key)).status, 200);
  const off = await boot({ ...env, EDGE_ORIGIN_KEY: "" });
  assert.equal((await phone(off, true)).age_pass, null);
  for (const answer of [
    await from(path, ""),
    await from(path, `${key}0`),
    await from(path.replace("grown", "GROWN"), key),
    await from(path, "", off),
  ]) {
    assert.match(String(answer.headers.get("cache-control")), /no-store/u);
    assert.deepEqual(await refusal(answer), [403, "AGE_CHECK_REQUIRED"]);
  }
  for (const odd of ["x/0", `${drama.id}/x`, `${drama.id}/501`])
    assert.equal((await from(`/api/v1/grown/dramas/${odd}`, key)).status, 404, odd);
  const bad = await boot({ ...env, EDGE_ORIGIN_KEY: "too short" });
  assert.equal(await bad.exited, 1);
  assert.match(bad.logs.join("\n"), /Invalid EDGE_ORIGIN_KEY/u);
  assert.equal(bad.logs.join("\n").includes("too short"), false);
});

/**
 * The members of an answer that its schema does not name, and those that it promises and are not there.
 * @param {any} schema @param {any} value @returns {string[]}
 */
function strange({ properties, required = [], items }, value, at = "") {
  if (Array.isArray(value)) return value.flatMap((one) => strange(items, one, `${at}[]`));
  if (properties === undefined || !(value instanceof Object)) return [];
  const [has, named] = [Object.keys(value), Object.keys(properties)];
  const wrong = [
    ...has.filter((n) => !named.includes(n)),
    ...required.filter((n) => !has.includes(n)),
  ];
  const inside = has.filter((n) => named.includes(n));
  return [
    ...wrong.map((name) => `${at}.${String(name)}`),
    ...inside.flatMap((name) => strange(properties[name], value[name], `${at}.${name}`)),
  ];
}
test("VD-302.09 the contract names every member of the free answers, and that nobody signs in for them", async () => {
  const dramas = [await onShow({ released: 7 }), await onShow(ADULT)];
  const { env, api } = await freeSite("bunny", LIMITS);
  const headers = { "x-edge-key": env.EDGE_ORIGIN_KEY };
  const { share } = await page(api, `dramas/${String(dramas[0]?.id)}`);
  const calls = dramas.flatMap(({ id }) => [
    ["getPublicDrama", `/api/v1/public/dramas/${id}`],
    ["listPublicEpisodes", `/api/v1/public/dramas/${id}/episodes`],
    ["openGrownEpisodes", `/api/v1/grown/dramas/${id}/0`],
  ]);
  calls.push(["openShareCode", `/api/v1/public/s/${share}`]);
  for (const [name, path] of calls) {
    const { security, responses } = OPERATIONS.find((o) => o.operationId === name) ?? {};
    const answer = await read(await ask(api, `GET ${String(path)}`, { headers }));
    assert.deepEqual(
      strange(responses["200"].content["application/json"].schema, answer),
      [],
      name,
    );
    assert.deepEqual([security, "401" in responses], [undefined, false], name);
  }
  const bare = '"required":["base","file","query","expires_at"]';
  assert.equal(JSON.stringify(OPERATIONS).includes(bare), false, "an address without its spare");
  const { responses } = OPERATIONS.find((o) => o.operationId === "createViewerTicket") ?? {};
  const { schema } = responses["200"].content["application/json"];
  for (const step of [true, false]) assert.deepEqual(strange(schema, await phone(api, step)), []);
});

/**
 * While the API is away: a phone that never took the step has no answer to it and gets no address, and neither does a pass
 * that was blocked, while the next phone goes on. @param {{ url: string }} edge @param {Drama} drama @param {AgePass[]} passes
 */
async function strangers(edge, drama, [blocked, other]) {
  const step = await fetch(`${edge.url}/api/v1/viewer/ticket`, { method: "POST" });
  assert.equal(step.status, 504);
  const said = await page(edge, `dramas/${drama.id}`);
  assert.equal(said.age_step, true);
  assert.deepEqual(await playing(drama, said.episodes.slice(0, 5)), []);
  const none = { base: `${edge.url}/api/v1/grown/`, query: "" };
  assert.equal((await grown(none, drama)).status, 403);
  assert.ok(blocked && other);
  const line = { [`pass:${String(number(blocked))}`]: Math.floor(Date.now() / 1000) + 3600 };
  await store.putJson("edge/blocked.json", JSON.stringify(line));
  await wait(5_100); // the edge reads its list every five seconds
  const both = [(await grown(blocked, drama)).status, (await grown(other, drama)).status];
  assert.deepEqual(both, [403, 200]);
  await store.putJson("edge/blocked.json", "{}");
}
for (const supplier of SUPPLIERS)
  test(`VD-302.17 ${supplier}: with age passes of 0, 12 and 23 hours 10 phones play 5 of 5 of 20 UA16 dramas for 60 minutes without API and database; a new phone and a blocked pass get 403`, async (t) => {
    const dramas = await manyOnShow(20, ADULT);
    for (const age of [0, 12, 23]) {
      const line = await openLine(links.app_user);
      const { api, edge } = await freeSite(supplier, { ...LIMITS, DATABASE_URL: line.url });
      const passes = await Promise.all(Array.from({ length: 10 }, () => agePass(api)));
      const from = Date.now() + age * HOUR;
      t.mock.timers.enable({ apis: ["Date"], now: from });
      const [first] = passes;
      assert.ok(first);
      for (const drama of dramas) {
        assert.equal((await page(edge, `dramas/${drama.id}`)).age_step, true);
        assert.equal((await grown(first, drama)).status, 200); // one phone's visit brings the page to the edge
      }
      await api.stop();
      await line.cut();
      for (const minutes of [0, 60]) {
        t.mock.timers.setTime(from + minutes * 60_000);
        const played = passes.flatMap((pass) => dramas.map((drama) => playedWith(pass, drama)));
        const all = await Promise.all(played);
        assert.equal(all.length, 200);
        for (const numbers of all) assert.deepEqual(numbers, FIVE, `${age} h, ${minutes} min`);
      }
      const [drama] = dramas;
      if (age === 23 && drama) await strangers(edge, drama, passes);
      t.mock.timers.reset();
    }
  });
