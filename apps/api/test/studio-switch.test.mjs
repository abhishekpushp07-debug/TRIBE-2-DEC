// VD-619.07: a crowd reads the page of a drama and plays its free episodes while the creator switches the plan on.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boot, newDrama, rowsOf, wait } from "../../../db/test/drama-lab.ts";
import { edgeEnv, openDouble, putFiles } from "../../../db/test/edge-lab.ts";
import { PageEdge, Reader } from "../../../db/test/page-edge.ts";
import { call, creator, LIMITS, save, turn } from "../../../db/test/sell-lab.ts";

const PLACES = 8;
const PHONES = 200;
const FILES = ["master.m3u8", "360/index.m3u8", "360/init.mp4", "360/000.m4s"];
const edge = await edgeEnv("cloudfront");
await openDouble(edge);
const servers = [await boot({ ...LIMITS, ...edge }), await boot({ ...LIMITS, ...edge })];

/** @typedef {{ number: number, free: boolean, play: { base: string, query: string } | null }} Episode */
/** @param {string} text @returns {{ free_episodes: number, episodes: Episode[] }} */
const pageOf = (text) => JSON.parse(text);

/** What the crowd has seen: which phones have the new page, and when one last held the old one. */
const seen = { switched: Infinity, phones: new Set(), lastOld: 0 };
const over = () => performance.now() - seen.switched > 60_000 || seen.phones.size === PHONES;

/** One phone: the page as often as its copy runs out, and one file of a free episode after the other.
 * @param {Reader} reader @param {number} phone */
async function watch(reader, phone) {
  await wait((phone * 37) % 3000);
  const number = 1 + (phone % 12);
  const play = pageOf(await reader.page()).episodes.find((e) => e.number === number)?.play;
  assert.ok(play, "a free episode has an address");
  let [played, broken] = [0, 0];
  while (!over()) {
    if (pageOf(await reader.page()).free_episodes === 12) seen.phones.add(phone);
    else seen.lastOld = performance.now();
    const file = String(FILES[played % FILES.length]);
    const got = await fetch(`${play.base}${file}?${play.query}`);
    await got.arrayBuffer();
    played += 1;
    if (got.status !== 200) broken += 1;
    await wait(400 + (phone % 5) * 40);
  }
  return { played, broken };
}

test("VD-619.07 the switch shows everywhere within 60 s, breaks no free episode that is playing and asks the server under 50 times", async (t) => {
  const drama = await newDrama(creator.id, { released: 12, drafts: 8 });
  const id = String(drama.id);
  await rowsOf("update app.dramas set free_episodes = 500 where id = $1", [id]);
  await putFiles(drama);
  await save(id, { from_episode: 13 });
  const path = `/api/v1/public/dramas/${id}`;
  const places = Array.from(
    { length: PLACES },
    (_, i) => new PageEdge(servers[i % servers.length]?.url ?? ""),
  );
  const phones = Array.from({ length: PHONES / PLACES }, (_, row) =>
    places.map((place, i) => watch(new Reader(place, path), row * PLACES + i)),
  );
  await wait(5000);
  assert.equal((await turn(id, "on")).status, 200);
  seen.switched = performance.now();
  const release = { key: /** @type {const} */ (true), body: { from: 13, to: 20 } };
  assert.equal((await call(`POST /api/v1/dramas/${id}/episodes/release`, release)).status, 200);
  const runs = await Promise.all(phones.flat());
  const late = Math.max(0, seen.lastOld - seen.switched) / 1000;
  const asked = places.flatMap((p) => p.asked).filter((at) => at * 1000 > seen.switched).length;
  const played = runs.map((run) => run.played).toSorted((a, b) => a - b);
  t.diagnostic(JSON.stringify({ lastOldPageAfterSeconds: late, asked, fewestPlayed: played[0] }));
  assert.equal(seen.phones.size, PHONES, "every phone has the new page");
  assert.ok(late < 60, `the last old page went after ${late} s`);
  assert.deepEqual([...new Set(runs.map((run) => run.broken))], [0]);
  assert.ok((played[0] ?? 0) > 10, "every phone played on");
  assert.ok(asked < 50, `${asked} calls to the server`);
  for (const place of places) {
    const { episodes } = pageOf((await place.get(path)).text);
    const free = episodes.filter((e) => e.free).map((e) => e.number);
    assert.deepEqual([episodes.length, Math.max(...free), free.length], [20, 12, 12]);
  }
});
