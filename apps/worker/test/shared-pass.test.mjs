// VD-319.01, .10, .12: one pass that plays at fifty addresses is closed within five minutes. The lines come late, the clock of the
// lines is moved by the test, and the way from the closing to the edge runs in real time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, newAccount, newDrama, read, rowsOf } from "../../../db/test/drama-lab.ts";
import { putFiles } from "../../../db/test/edge-lab.ts";
import {
  blocking,
  home,
  homes,
  lineSite,
  notices,
  nothingWaits,
  passFor,
  playAll,
  playAt,
  playlist,
  wholePass,
} from "../../../db/test/line-lab.ts";
import { payer } from "../../../db/test/phone-lab.ts";
import { refusedAfter } from "../../../db/test/purge-lab.ts";
import { caller, hiring } from "../../../db/test/safety-kit.ts";

/** @typedef {import("../../../db/test/line-lab.ts").LineSite} Site */
const creator = await newAccount();
const drama = await newDrama(creator.id, { released: 8 });
const grown = await newDrama(creator.id, { released: 7, rating: "UA16" });
for (const one of [drama, grown]) await putFiles(one, ["master.m3u8"]);
const [locked, fifty, here] = [playlist(drama, 7), homes(50), home(9_000)];

/** Looks until the finder has closed something; the seconds from the plays to then. @param {Site} s */
async function untilFound(s) {
  const began = s.clock.now().getTime();
  await s.look(29_999);
  for (let i = 0; i < 5 && s.said.length === 0; i++) await s.look();
  return (s.clock.now().getTime() - began) / 1000;
}

test("a pass at 50 addresses is refused at all 50 within 5 minutes though every line is 60 s late, and its owner reads why", async () => {
  const s = await lineSite(60_000);
  const [who, neighbour] = [await payer(drama), await payer(drama)];
  const pass = await wholePass(s.api, drama, who);
  const other = await wholePass(s.api, drama, neighbour);
  await s.look(0);
  s.clock.advance(30_001); // the worst moment: one look will come a millisecond too early for these lines
  assert.deepEqual(await playAll(pass, locked, fifty), { 200: 50 });
  assert.equal(await playAt(other, locked, here), 200);
  await nothingWaits();
  const found = await untilFound(s);
  assert.deepEqual(s.said, [{ msg: "pass_closed", addresses: 50 }]);
  const stop = blocking(s);
  const way = await refusedAfter(async () => (await playAll(pass, locked, fifty))[403] === 50);
  await stop();
  const seconds = Math.round(found + way / 1000);
  const parts = { until_found_s: found, from_there_to_the_edge_ms: way };
  console.log(JSON.stringify({ evidence: "VD-319.01", closing_time_s: seconds, ...parts }));
  assert.ok(seconds < 300, `closed after ${seconds} s`);
  assert.equal(await playAt(other, locked, here), 200, "another viewer plays on");
  const next = await wholePass(s.api, drama, who);
  assert.equal(await playAt(next, locked, here), 200, "the owner has a new pass at once");
  const [line, ...more] = await notices(s.api, who);
  assert.deepEqual([line.kind, line.detail, more], ["pass_closed", "50", []]);
  assert.match(line.en.body, /playing at 50 places.*You can play on at once/u);
  assert.match(line.hi.body, /50 जगहों/u);
  assert.deepEqual(await notices(s.api, neighbour), []);
});

const site = await lineSite();
const viewer = await payer(drama, grown);
/** A new pass of the viewer plays at fifty addresses, and the finder looks. */
async function sell() {
  const pass = await wholePass(site.api, drama, viewer);
  assert.deepEqual(await playAll(pass, locked, fifty), { 200: 50 });
  await site.look(91_000);
}
const kinds = async () => (await notices(site.api, viewer)).map((n) => n.kind);
/** What the viewer plays of the free episodes: the shared address, and episode 1 of a UA16 drama by a pass. */
async function freeOnes() {
  const route = `GET /api/v1/public/dramas/${String(drama.id)}/next`;
  const next = await read(await ask(site.api, route));
  const { passes, episodes } = (await passFor(site.api, grown, viewer)).body;
  const folder = String(episodes[0].path);
  return Promise.all([
    playAt(next.episodes[0].play, "master.m3u8", here),
    playAt(passes[episodes[0].pass], `${folder}master.m3u8`, here),
  ]);
}

test("the first two closings in 7 days give a new pass at once, the third waits for staff, and free episodes play all the time", async () => {
  await nothingWaits();
  const stop = blocking(site);
  for (const told of [["pass_closed"], ["pass_closed", "pass_closed"]]) {
    await sell();
    assert.deepEqual(await kinds(), told);
    const again = await wholePass(site.api, drama, viewer);
    assert.equal(await playAt(again, locked, here), 200);
    assert.deepEqual(await freeOnes(), [200, 200]);
  }
  const running = await wholePass(site.api, drama, viewer);
  await sell();
  assert.deepEqual(await kinds(), ["pass_waits", "pass_closed", "pass_closed"]);
  const { status, body } = await passFor(site.api, drama, viewer);
  assert.deepEqual([status, body.code], [403, "FORBIDDEN"]);
  await refusedAfter(async () => (await playAt(running, locked, here)) === 403);
  assert.deepEqual(await freeOnes(), [200, 200]);
  await stop();
});

test("a reviewer reads the numbers within 24 hours; when nothing is wrong the viewer plays again and the count begins anew", async () => {
  const staff = await hiring(rowsOf, new Map())(["reviewer"]);
  const call = caller(site.api.url);
  const list = await call("GET /staff/cases", null, staff);
  const [found, ...more] = JSON.parse(JSON.stringify(list.body.items));
  assert.deepEqual([found.kind, found.targetId, more], ["account", viewer.id, []]);
  assert.equal(found.category, "shared_pass");
  const hours = (Date.parse(found.dueAt) - Date.now()) / 3_600_000;
  assert.ok(hours > 23 && hours <= 24, `due in ${hours} hours`);
  const file = `/staff/cases/${String(found.id)}`;
  const { body } = await call(`GET ${file}`, null, staff);
  assert.match(JSON.stringify(body), /addresses that each played at: 50, 50, 50/u);
  assert.equal((await call(`POST ${file}/claim`, { version: 1 }, staff)).status, 200);
  const well = { version: 2, decision: "no_breach" };
  assert.equal((await call(`POST ${file}/decide`, well, staff)).status, 200);
  assert.equal((await kinds())[0], "pass_back");
  const stop = blocking(site);
  const back = await wholePass(site.api, drama, viewer);
  assert.equal(await playAt(back, locked, here), 200);
  await stop();
  await sell();
  assert.equal((await kinds())[0], "pass_closed");
  assert.equal((await passFor(site.api, drama, viewer)).status, 200);
});
