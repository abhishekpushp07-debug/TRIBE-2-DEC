// VD-120.04 and VD-120.08 (plan 07): the page behind a sent link at the edge: how fast a reader has it with its covers, what it
// costs when everybody opens one link at once, and how soon a new title and a new cover are in it.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { READERS, SHARED, newCover, told } from "../../../db/test/link-page.ts";
import { PageEdge, listen } from "../../../db/test/page-edge.ts";
import { calm, freePort, startApi } from "../dist/test/harness.js";

const port = await freePort();
const EDGE = `http://127.0.0.1:${port}`;
let api = "";
const { s, call, close } = await openApi("rush", async (env) => {
  const edge = {
    EDGE_SUPPLIER: "bunny",
    EDGE_BASE_URL: EDGE,
    EDGE_SIGNING_KEY: "a-zone-key-for-tests",
  };
  const started = await startApi({ ...env, ...edge });
  api = started.url;
  return started;
});
after(close);
const { account: as } = await creator(s, call);
const edge = new PageEdge(api);

/** @param {number} ms */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** A new cover whose two pictures hold only the name of their folder. @param {string} drama */
async function cover(drama) {
  const folder = await newCover(s, drama, SHARED);
  const picture = Buffer.alloc(290_000, folder);
  for (const { file } of SHARED.share) edge.store.set(folder + file, picture);
  return folder;
}
/** A public drama of one episode with a cover, and the address behind its link. */
async function drama() {
  const { id } = await released(s, call, [as, 1]);
  const folder = await cover(id);
  const { share } = (await call(`GET /api/v1/public/dramas/${id}`)).body;
  return { id, folder, link: `/api/v1/public/preview/${share}` };
}

test("VD-120.04 a link reader has the page and its two covers from the edge within 500 ms, 200 readings, 40 of them cold", async (t) => {
  t.after(await listen(edge, port));
  const links = [];
  for (let i = 0; i < 40; i += 1) links.push((await drama()).link);
  const times = [];
  for (const [link, reader] of links.flatMap((one) => READERS.map((name) => [one, name]))) {
    const start = performance.now();
    const page = await fetch(EDGE + String(link), { headers: { "user-agent": String(reader) } });
    const pictures = told(await page.text(), "og:image");
    const covers = await Promise.all(
      pictures.map(async (address) => (await fetch(address)).arrayBuffer()),
    );
    times.push(performance.now() - start);
    assert.deepEqual(
      covers.map((picture) => picture.byteLength),
      [290_000, 290_000],
    );
  }
  assert.equal(times.length, 200);
  const p95 = Number(times.toSorted((a, b) => a - b)[189]);
  t.diagnostic(`p95 ${p95.toFixed(1)} ms, load ${Number(loadavg()[0]).toFixed(1)}`);
  if (calm(t)) assert.ok(p95 < 500);
});

/** Places of the edge with a memory of their own; each asks the origin for itself. */
const PLACES = Array.from({ length: 20 }, (_, i) => i);
/** What a person near this place sees: the title, and the cover by the folder it came from. @param {string} link @param {number} place */
async function visit(link, place) {
  const page = (await edge.open(link, place)).body.toString();
  const [picture = ""] = told(page, "og:image");
  const { status, body } = await edge.open(picture, place);
  return { title: told(page, "og:title")[0], folder: body.toString("latin1", 0, 73), status };
}

test("VD-120.08 100,000 people open one link within 10 s: under 50 calls to API and store together", async (t) => {
  const { folder, link } = await drama();
  assert.equal(folder.length, 73);
  const before = edge.calls.length;
  const people = [];
  for (let i = 0; i < 100_000; i += 1) {
    people.push(visit(`${link}?fbclid=${randomUUID()}`, i % PLACES.length)); // chat apps add a word of their own to each tap
    edge.later(0.1);
    if (i % 1000 === 999) await wait(0);
  }
  for (const seen of await Promise.all(people))
    assert.deepEqual(seen, { title: "Rang", folder, status: 200 });
  const calls = edge.calls.length - before;
  t.diagnostic(`100,000 opens at ${PLACES.length} places: ${calls} calls to API and store`);
  assert.ok(calls < 50);
});

test("VD-120.08 a new title and a new cover are in the previews of every place within 60 s", async (t) => {
  const { id, folder, link } = await drama();
  const everywhere = () => Promise.all(PLACES.map((place) => visit(link, place)));
  assert.deepEqual(new Set((await everywhere()).map((seen) => seen.folder)), new Set([folder]));
  const { status } = await call(`PATCH /api/v1/dramas/${id}`, {
    as,
    match: (await call(`GET /api/v1/dramas/${id}`, { as })).body.revision,
    body: { title: "Rang Two" },
  });
  assert.equal(status, 200);
  const second = await cover(id);
  // In real time until the API itself shows both. From then on only the copies at the edge are old, and their clock can run ahead.
  const changed = performance.now();
  const own = async () => (await fetch(api + link)).text();
  while (!(await own()).includes(second)) await wait(100);
  const heard = performance.now() - changed;
  let ahead = 0;
  while ((await everywhere()).some((seen) => seen.title !== "Rang Two" || seen.folder !== second)) {
    assert.ok(ahead < 60_000, "an old preview after 60 s");
    edge.later(1000);
    ahead += 1000;
    await wait(20); // for the calls that this second began
  }
  const took = (heard + ahead) / 1000;
  t.diagnostic(`the last old preview was seen ${took.toFixed(1)} s after the change`);
  assert.ok(took < 60);
});
