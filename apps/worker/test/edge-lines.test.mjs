// VD-319.10: how the worker reads the edge's log: every page, every line once; and the worker itself, from its start.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newAccount, newDrama } from "../../../db/test/drama-lab.ts";
import { putFiles } from "../../../db/test/edge-lab.ts";
import {
  homes,
  lineSite,
  notices,
  nothingWaits,
  openLines,
  playAll,
  playlist,
  wholePass,
} from "../../../db/test/line-lab.ts";
import { payer } from "../../../db/test/phone-lab.ts";
import { refusedAfter } from "../../../db/test/purge-lab.ts";
import { workerSite } from "../../../db/test/worker-lab.ts";

const creator = await newAccount();
const drama = await newDrama(creator.id, { released: 6 });
await putFiles(drama, ["master.m3u8"]);
const s = await lineSite();

test("25,000 lines of a minute come in pages, each line once, and none from before or after", async () => {
  const start = s.clock.now().getTime();
  s.log.write("pass of before");
  s.clock.advance(1);
  for (let i = 0; i < 25_000; i++) {
    s.log.write(`pass ${i}`);
    if (i > 12_000 && i % 500 === 499) s.clock.advance(2000); // the first 12,000 are more than one page
  }
  const end = s.clock.now().getTime();
  s.log.write("pass of after");
  s.log.calls.splice(0);
  /** @type {string[]} */
  const got = [];
  const take = (/** @type {string} */ line) => got.push(line.split(" ").slice(1).join(" "));
  await openLines(s.env).read(start + 1, end, take);
  assert.equal(got.length, 25_000);
  assert.deepEqual(new Set(got), new Set(Array.from({ length: 25_000 }, (_, i) => `pass ${i}`)));
  assert.equal(s.log.calls.length, 7, "one call for each part, and one more for the second page");
});

test("without a named log nobody looks, and a log without a key stops the worker by the name of the setting", () => {
  assert.equal(openLines({ ...s.env, EDGE_LINES_GROUP: "" }), null);
  const without = { ...s.env, EDGE_PURGE_KEY_ID: "" };
  assert.throws(() => openLines(without), /^Error: Invalid EDGE_PURGE_KEY_ID$/u);
});

test("the worker itself looks at its start: a pass that played at 50 addresses is on the edge's block list a moment later", async (t) => {
  const site = await workerSite();
  const who = await payer(drama);
  const pass = await wholePass(s.api, drama, who);
  s.clock.set(new Date(Date.now() - 100_000));
  assert.deepEqual(await playAll(pass, playlist(drama, 6), homes(50)), { 200: 50 });
  await nothingWaits();
  s.clock.set(new Date());
  await site.spoil(); // an empty list is there
  const { EDGE_LINES_GROUP = "", EDGE_LINES_URL = "" } = s.env;
  const running = site.start(t, { EDGE_LINES_GROUP, EDGE_LINES_URL });
  const name = `pass:${String(/v=([0-9a-f]{16})/u.exec(pass.query)?.[1])}`;
  const listed = async () => name in (await site.list());
  const took = await refusedAfter(listed).catch((/** @type {unknown} */ error) => {
    throw new Error(running.out(), { cause: error });
  });
  console.log(JSON.stringify({ evidence: "VD-319.10", from_its_start_to_the_list_ms: took }));
  assert.equal((await notices(s.api, who))[0]?.kind, "pass_closed");
  assert.match(running.out(), /"msg":"pass_closed".*"addresses":50/u);
  assert.ok(s.log.calls.includes("PutRetentionPolicy"));
  assert.equal(await running.stop(), 0);
});
