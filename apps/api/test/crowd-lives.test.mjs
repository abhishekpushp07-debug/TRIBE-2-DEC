// VD-309.02, VD-310.01 and VD-310.05 (plan 07): how long a public answer lives, on a clock that the test moves.
import assert from "node:assert/strict";
import { once } from "node:events";
import { loadavg } from "node:os";
import { test } from "node:test";
import express from "express";
import { Edge, originAt } from "../../../scripts/drama/load/places.ts";
import * as edge from "../dist/src/drama/edge.js";

/** @typedef {keyof typeof edge.RULES} Rule */
/** @type {Rule[]} */
const PAGES = ["channel", "drama", "episodes", "share", "feed", "playlists", "search"];
const EIGHT = Date.parse("2026-12-24T14:30:00Z"); // 20:00:00 in India

/** The seconds that a Cache-Control header gives to one of its parts. @param {string} control @param {string} part */
const seconds = (control, part) => Number(new RegExp(`\\b${part}=(\\d+)`, "u").exec(control)?.[1]);

/**
 * The local edge in front of a listener whose route "/<rule>/<key>" answers through publicJson.
 * @param {import("node:test").TestContext} t
 * @param {(key: string) => object} load
 */
async function front(t, load) {
  const app = express();
  app.get("/:rule/:key", (req, res) => {
    const { rule, key } = req.params;
    const name = PAGES.find((page) => page === rule) ?? "drama";
    return edge.publicJson(req, res, `${rule}:${key}`, name, () => Promise.resolve(load(rule)));
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  return new Edge(originAt(`http://127.0.0.1:${address.port}`), { places: 1, shield: false });
}

test("VD-310.05 a million draws of the life of each row: none above its number, and more than a quarter between them", () => {
  /** @type {Rule[]} */
  const rows = [...PAGES, "missing"];
  assert.deepEqual(Object.keys(edge.RULES).toSorted(), rows.toSorted());
  for (const name of rows) {
    const { phone, edge: most, refill, error } = edge.RULES[name];
    const drawn = new Set();
    for (let i = 0; i < 1_000_000; i += 1) drawn.add(edge.cacheControl(name));
    const lives = [...drawn].map((control) => seconds(control, "s-maxage"));
    const [least, longest] = [Math.min(...lives), Math.max(...lives)];
    assert.equal(lives.filter((life) => life > most).length, 0, `${name}: ${longest} of ${most}`);
    assert.ok(least >= 1 && (longest - least) / longest >= 0.25, `${name}: ${least}-${longest}`);
    assert.ok(phone + longest + refill + edge.PROCESS_MS / 1000 <= 60, name);
    const rest = `max-age=${phone}, s-maxage=N, stale-while-revalidate=${refill}, stale-if-error=${error}`;
    const others = new Set([...drawn].map((control) => control.replace(/(?<=s-maxage=)\d+/u, "N")));
    assert.deepEqual([...others], [`public, ${rest}`], "nothing else is drawn");
  }
});

test("VD-310.01 2,000 keys filled in one second: for ten minutes the busiest second of refills stays under twice the mean", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: EIGHT });
  let reads = 0;
  const near = await front(t, () => {
    reads += 1;
    return { made: Date.now() };
  });
  const keys = Array.from({ length: 2_000 }, (_, i) => `/drama/${i}`);
  await Promise.all(keys.map((key) => near.get(0, key)));
  assert.deepEqual([near.reads, reads], [2_000, 2_000], "a cold start");
  const refills = [];
  for (let second = 1; second <= 600; second += 1) {
    t.mock.timers.setTime(EIGHT + second * 1000);
    const before = near.reads;
    await Promise.all(keys.map((key) => near.get(0, key)));
    while (reads < near.reads) await new Promise((done) => setImmediate(done)); // before the clock moves on
    refills.push(near.reads - before);
  }
  const busiest = Math.max(...refills);
  const mean = (near.reads - 2_000) / 600;
  for (let from = 0; from < 600; from += 10) {
    const most = Math.max(...refills.slice(from, from + 10));
    console.log(`${String(from).padStart(3)} s ${"#".repeat(Math.round(most / 4))} ${most}`);
  }
  const numbers = { busiest, mean: Math.round(mean), times: (busiest / mean).toFixed(2) };
  console.log(JSON.stringify({ evidence: "refills a second", ...numbers, load: loadavg()[0] }));
  assert.ok(busiest < 2 * mean, `${busiest} in one second, ${mean.toFixed(0)} in the mean`);
  assert.equal(near.reads, reads, "one read of the database for each refill");
});

test("VD-309.02 release at 20:00:00: on every row an answer of 19:59:20 is over by then, and is never served late", () => {
  for (const name of [...PAGES, /** @type {const} */ ("missing")])
    for (const left of [40, 12.7, 8, 1.2, 1, 0.9, 0.001]) {
      const control = edge.cacheControl(name, left);
      const [own, shared] = ["max-age", "s-maxage"].map((part) => seconds(control, part));
      const late = seconds(control, "stale-while-revalidate");
      assert.ok(
        Number(own) + Number(shared) + late <= left,
        `${name} ${left} s before: ${control}`,
      );
      assert.ok(Number(shared) <= edge.RULES[name].edge, "the table caps the life");
      if (left <= edge.RULES[name].edge / 3) assert.equal(shared, Math.floor(left), control);
    }
});

test("VD-309.02 every row, a phone and the edge read ten times a second over a release: 0 answers cross its time", async (t) => {
  const begin = EIGHT - 90_000;
  t.mock.timers.enable({ apis: ["Date"], now: begin });
  const until = new Date(EIGHT);
  const near = await front(t, (rule) => {
    if (Date.now() >= EIGHT) return { made: Date.now() };
    if (rule === "early") return new edge.Gone("unknown", [], until);
    return new edge.Page({ made: Date.now() }, { until });
  });
  /** What each phone holds, and until when. @type {Map<string, { body: string, until: number }>} */
  const phones = new Map();
  /** @param {string} rule */
  const read = async (rule) => {
    const held = phones.get(rule);
    if (held && Date.now() < held.until) return held.body;
    const { status, control, body } = await near.get(0, `/${rule}/one`);
    assert.equal(status, rule === "early" && Date.now() < EIGHT ? 404 : 200, `${rule} ${control}`);
    phones.set(rule, { body, until: Date.now() + seconds(control, "max-age") * 1000 });
    return body;
  };
  let [reads, crossed] = [0, 0];
  for (let now = begin; now < EIGHT + 60_000; now += 100) {
    t.mock.timers.setTime(now);
    for (const body of await Promise.all([...PAGES, "early"].map(read))) {
      reads += 1;
      /** @type {{ made?: number }} */
      const { made = 0 } = JSON.parse(body);
      if (now >= EIGHT && made < EIGHT) crossed += 1;
    }
  }
  assert.deepEqual([reads, crossed], [1_500 * (PAGES.length + 1), 0]);
  assert.ok(near.reads < 500, `${near.reads} calls to the origin`);
});
