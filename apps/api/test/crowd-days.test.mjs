// VD-310.02 (plan 07): the free addresses of a drama change at a time of its own.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import * as play from "../dist/src/drama/playback/play.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = Date.parse("2026-12-24T14:30:00Z");
const EDGE = {
  EDGE_SUPPLIER: /** @type {const} */ ("bunny"),
  EDGE_BASE_URL: "https://edge.example.invalid",
  EDGE_KEY_ID: "",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const PACK = "0".repeat(32);
/** Ids as the database makes them: the time first, random digits last. The same ones in every run. */
const DRAMAS = Array.from({ length: 10_000 }, (_, i) => {
  const end = createHash("sha256").update(String(i)).digest("hex");
  return `019b5000-${end.slice(0, 4)}-7${end.slice(4, 7)}-8${end.slice(7, 10)}-${end.slice(10, 22)}`;
});

/** How often the most frequent value stands in a list. @param {number[]} values */
function busiest(values) {
  /** @type {Map<number, number>} */
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Math.max(...counts.values());
}

test("VD-310.02 10,000 dramas over 48 hours: no minute changes more than twice the mean number of pages", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: START });
  play.openPlay(EDGE);
  /** @type {(drama: string, minute: number) => string} */
  const at = (drama, minute) => {
    t.mock.timers.setTime(START + minute * MINUTE);
    const [free, cover] = [play.freePlay(drama, PACK, "U"), play.coverPlay(drama, PACK, "U")];
    const left = (Date.parse(free?.expires_at ?? "") - Date.now()) / HOUR;
    assert.ok(left >= 48 && left <= 72, `${left} hours`);
    return JSON.stringify([free, cover]);
  };
  /** The minute of this hour in which the page of a drama changes, if it does. @param {string} drama @param {number} hour */
  const change = (drama, hour) => {
    let [from, to] = [hour * 60, (hour + 1) * 60];
    const old = at(drama, from);
    if (at(drama, to) === old) return [];
    while (to - from > 1) {
      const middle = Math.floor((from + to) / 2);
      if (at(drama, middle) === old) from = middle;
      else to = middle;
    }
    return [to];
  };
  const hours = Array.from({ length: 48 }, (_, hour) => hour);
  const changes = DRAMAS.flatMap((drama) => {
    const own = hours.flatMap((hour) => change(drama, hour));
    assert.ok(own.length >= 2, "no address stands for longer than a day");
    return own;
  });
  const [most, mean] = [busiest(changes), changes.length / (48 * 60)];
  console.log(JSON.stringify({ evidence: "pages changed a minute", most, mean: mean.toFixed(1) }));
  assert.ok(most <= 2 * mean, `${most} pages in one minute, ${mean.toFixed(1)} in the mean`);
});

test("VD-310.02 every process gives a drama the same window", async () => {
  const script = `
    require("node:test").mock.timers.enable({ apis: ["Date"], now: ${START} });
    const play = require(process.argv[1]);
    play.openPlay(${JSON.stringify(EDGE)});
    const all = ${JSON.stringify(DRAMAS.slice(0, 1_000))}.map((id) => play.freePlay(id, "${PACK}", "U"));
    process.stdout.write(JSON.stringify([new Set(all.map((one) => one.expires_at)).size, all]));`;
  const file = join(import.meta.dirname, "../dist/src/drama/playback/play.js");
  const run = () => promisify(execFile)(process.execPath, ["-e", script, file], { maxBuffer: 1e8 });
  const said = (await Promise.all([run(), run(), run()])).map(({ stdout }) => stdout);
  assert.equal(new Set(said).size, 1, "three processes, one text");
  assert.ok(JSON.parse(String(said[0]))[0] > 900, "nearly every drama has a window of its own");
});
