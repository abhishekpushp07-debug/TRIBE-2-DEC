// VD-319.05, .11: people who move between Wi-Fi and mobile data are never taken for thieves, and nothing of where they were is kept.
// 75 minutes of an evening on a moved clock; every playlist goes over the wire to the edge double.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { inLines, newAccount, newDrama, rowOf, rowsOf } from "../../../db/test/drama-lab.ts";
import { putFiles } from "../../../db/test/edge-lab.ts";
import {
  home,
  homes,
  lineSite,
  playAll,
  playAt,
  playlist,
  wholePass,
} from "../../../db/test/line-lab.ts";
import { payer } from "../../../db/test/phone-lab.ts";

const SESSIONS = 1000;
const STOPS = 6;
const LOADS = 3;
const creator = await newAccount();
const drama = await newDrama(creator.id, { released: 6 });
await putFiles(drama, ["master.m3u8"]);
const file = playlist(drama, 6);
const s = await lineSite();

/**
 * Where a phone is. Wi-Fi: a home of its own, every second one with addresses of the new form, whose second half the phone
 * changes at every load. Mobile data: one address for 100 phones of the old form, or a new network at every sign-on.
 * @param {number} phone @param {number} stop @param {number} load
 */
function addressOf(phone, stop, load) {
  const mobile = stop % 2 === 1;
  if (phone % 2 === 0)
    return home(2 * (mobile ? 900_000 + (phone % 10) + 10 * stop : phone * STOPS + stop));
  const network = home(2 * (phone * STOPS + stop) + 1);
  return `${network.slice(0, network.indexOf("::"))}:${load + 1}:0:${phone.toString(16)}:${load}`;
}
/** @type {Set<string>} */
const used = new Set();

/** An evening of these passes: at each of six places three playlists; the 11th time a sold pass plays at 50 homes. @param {any[]} passes @param {any} sold */
async function evening(passes, sold) {
  /** @type {Record<string, number>} */
  const count = {};
  for (let round = 0; round < STOPS * LOADS; round++) {
    const phones = passes.entries();
    const load = async (/** @type {[number, any]} */ [i, pass]) => {
      const ip = addressOf(i, Math.floor(round / LOADS), round % LOADS);
      used.add(ip);
      const status = await playAt(pass, file, ip);
      count[status] = (count[status] ?? 0) + 1;
    };
    await inLines(phones, load, 40);
    if (round === 10) assert.deepEqual(await playAll(sold, file, homes(50, 700_000)), { 200: 50 });
    for (let minute = 0; minute < 4; minute++) await s.look();
  }
  await s.look();
  return count;
}
/** How many addresses each pass has in the edge's log, sorted. */
function spreads() {
  /** @type {Map<string, Set<string>>} */
  const seen = new Map();
  for (const { text } of s.log.rows()) {
    const [pass, from] = [text.slice(-30, -14), text.slice(-13)];
    seen.set(pass, (seen.get(pass) ?? new Set()).add(from));
  }
  return [...seen.values()].map((from) => from.size).sort((a, b) => a - b);
}

test("1,000 sessions with 5 changes of address each are never closed and never told off; the one sold pass among them is", async () => {
  /** @type {import("@tribe/fixtures").SeededAccount[]} */
  const people = [];
  while (people.length < SESSIONS) people.push(await payer(drama));
  /** @type {any[]} */
  const passes = [];
  const take = async (/** @type {[number, typeof people[number]]} */ [i, who]) => {
    passes[i] = await wholePass(s.api, drama, who);
  };
  await inLines(people.entries(), take);
  const seller = await payer(drama);
  const count = await evening(passes, await wholePass(s.api, drama, seller));
  assert.deepEqual(count, { 200: SESSIONS * STOPS * LOADS });
  assert.deepEqual(spreads(), [...Array(SESSIONS).fill(STOPS), 50]);
  assert.deepEqual(s.said, [{ msg: "pass_closed", addresses: 50 }]);
  const told = await rowsOf("select owner_id as id from app.notices where kind like 'pass%'");
  const over = await rowsOf("select viewer_id as id from app.passes where over");
  assert.deepEqual([told, over], [[{ id: seller.id }], [{ id: seller.id }]]);
  const evidence = { evidence: "VD-319.05", sessions: SESSIONS, plays: count[200], closed: 0 };
  console.log(JSON.stringify({ ...evidence, addresses: used.size }));
});

/** Every word that looks like an address of either form. @param {string} text */
const addressesIn = (text) =>
  text.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){3,7}/gu) ?? [];
/** How many of the addresses of that evening stand in a text. @param {string} text */
const plain = (text) => addressesIn(text).filter((ip) => used.has(ip)).length;

test("after that evening no table, no log and no backup holds an address, and only the edge's own log a hash of one", async () => {
  const { name } = await rowOf("select current_database() as name");
  const dump = ["scripts/pg-local.sh", "pg_dump", "-d", String(name)];
  const backup = execFileSync("bash", dump, { encoding: "utf8", maxBuffer: 2 ** 30 });
  assert.ok(backup.includes("COPY app.passes_"), "the backup holds the rows");
  assert.ok(backup.includes("pass_closed"));
  const edge = s.log.rows().map((row) => row.text);
  const ours = [backup, s.api.logs.join("\n"), JSON.stringify(s.said)];
  assert.ok(used.size > 10_000 && edge.length > 18_000);
  assert.deepEqual([...ours, edge.join("\n")].map(plain), [0, 0, 0, 0]);
  const planted = [backup, ...[...used].slice(0, 9)].join(" ");
  assert.equal(plain(planted), 9, "the search finds what is there");
  const hashes = new Set(edge.map((text) => text.slice(-13)));
  const numbers = new Set([...hashes].map((hash) => String(Number.parseInt(hash, 16))));
  const words = ours.flatMap((text) => text.match(/\b[0-9a-f]{12,17}\b/gu) ?? []);
  assert.deepEqual([hashes.size > 4000, words.length > 1000], [true, true]);
  assert.deepEqual(
    words.filter((word) => hashes.has(word) || numbers.has(word)),
    [],
  );
});

test("the same home has another hash the next day, and after 24 hours the edge's log is empty", async () => {
  const pass = await wholePass(s.api, drama, await payer(drama));
  const last = () => s.log.rows().map((row) => row.text.slice(-13));
  for (let i = 0; i < 2; i++) assert.equal(await playAt(pass, file, home(4)), 200);
  const [first, again] = last().slice(-2);
  assert.equal(first, again, "the same day, the same hash");
  s.clock.advance(24 * 3_600_000);
  assert.deepEqual(last(), []);
  assert.equal(await playAt(pass, file, home(4)), 200);
  assert.equal(last().length, 1);
  assert.notEqual(last()[0], first, "another day, another hash");
});
