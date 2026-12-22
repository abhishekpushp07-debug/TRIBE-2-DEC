// VD-304.10 and the last part of VD-304.02: the rules of the edge go out under a number, and one command brings the last good ones
// back. The supplier's API is the double's; the log and the bytes of every version lie in the object store.
import assert from "node:assert/strict";
import { test } from "node:test";
import { publishSite } from "../../../db/test/publish-lab.ts";
import { packed, sha256 } from "../../../scripts/drama/edge-rules.ts";

const REFUSES_ALL = "async function handler() { return { statusCode: 403 }; }\n";
const said = { who: "release.officer", why: "a test of the tool" };

test("VD-304.10 VD-304.02 a rule that refuses all goes out, and one command brings the last good one back: plays work again within 5 minutes, both versions with who and why stand in the log", async () => {
  const s = await publishSite();
  const from = Date.now();
  await s.command("publish", "release.officer", "the first rules");
  assert.equal(s.edge.rules(), sha256(await packed()), "the edge runs the very bytes of our file");
  assert.equal(await s.play(), 200);
  await s.tool.publish(s.at(), { who: "release.officer", why: "a slip of the pen" }, REFUSES_ALL);
  assert.equal(await s.play(), 403);
  const tap = Date.now();
  await s.command("back", "duty.officer", "every play is refused");
  assert.equal(await s.play(), 200);
  const took = Date.now() - tap;
  console.log(JSON.stringify({ evidence: "VD-304.10", back_ms: took }));
  assert.ok(took < 5 * 60_000);
  const log = (await s.command("log"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    log.map(({ did, version, left, who, why, live }) => [did, version, left, who, why, live]),
    [
      ["publish", 1, 0, "release.officer", "the first rules", true],
      ["publish", 2, 1, "release.officer", "a slip of the pen", true],
      ["back", 1, 2, "duty.officer", "every play is refused", true],
    ],
  );
  for (const { at } of log) assert.ok(Date.parse(at) >= from && Date.parse(at) <= Date.now(), at);
  assert.deepEqual(
    log.map((one) => one.sha256),
    [s.edge.rules(), sha256(REFUSES_ALL), s.edge.rules()],
  );
});

test("VD-304.10 the last three versions stand ready, and a version that was taken back is never the good one", async () => {
  const s = await publishSite();
  const code = await packed();
  for (const n of [1, 2, 3, 4]) await s.tool.publish(s.at(), said, `${code}// ${n}\n`);
  for (const n of [3, 2, 1]) {
    await s.tool.back(s.at(), said);
    assert.deepEqual([s.edge.rules(), await s.play()], [sha256(`${code}// ${n}\n`), 200]);
  }
  await assert.rejects(s.tool.back(s.at(), said), /no earlier version/u);
  await s.tool.publish(s.at(), said, REFUSES_ALL);
  assert.equal(await s.play(), 403);
  await s.tool.back(s.at(), said);
  assert.equal(s.edge.rules(), sha256(`${code}// 1\n`), "2, 3 and 4 were taken back");
});

test("VD-304.10 nothing goes out unwritten, with a wrong login or over somebody else's change, and what lost its mark is taken back all the same", async () => {
  const s = await publishSite();
  await s.tool.publish(s.at(), said, await packed());
  const good = s.edge.rules();
  const away = () => Promise.reject(new Error("the store is away"));
  await assert.rejects(s.tool.publish(s.at(away), said, REFUSES_ALL), /store is away/u);
  const thief = { ...s.at(), rules: s.thief };
  await assert.rejects(s.tool.publish(thief, said, REFUSES_ALL), /answered 403/u);
  await assert.rejects(s.command("back", "duty.officer"), /usage/u);
  const { state } = await s.rules.look();
  await s.rules.put({ code: `${await packed()}// faster\n`, version: 7 }, state);
  await assert.rejects(s.rules.put({ code: REFUSES_ALL, version: 8 }, state), /somebody else/u);
  assert.equal(await s.play(), 200);
  let writes = 0;
  const once = (/** @type {[string, string, number]} */ ...line) =>
    ++writes > 1 ? away() : s.write(...line);
  await assert.rejects(s.tool.publish(s.at(once), said, REFUSES_ALL), /store is away/u);
  assert.equal(await s.play(), 403, "it went out, and its mark did not");
  await s.tool.back(s.at(), said);
  assert.deepEqual([s.edge.rules(), await s.play()], [good, 200]);
});
