// VD-304.03: one block list with four kinds of line. At CloudFront it is the supplier's own list, which our check reads there; the
// worker brings it in line with our table, and whatever happens to a call, it ends as the table says.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { targetOf } from "../../../db/test/check-lab.ts";
import { admin, built, worker } from "../../../db/test/drama-lab.ts";
import { store, SUPPLIERS } from "../../../db/test/edge-lab.ts";
import {
  addLines,
  dropLines,
  forgetLines,
  listParts,
  listSite,
  nameOf,
  told,
} from "../../../db/test/list-lab.ts";
import { refusedAfter } from "../../../db/test/purge-lab.ts";

/** @typedef {import("../../../db/test/list-lab.ts").ListSite} Site */
/** @typedef {import("../../../db/test/list-lab.ts").Kind} Kind */
const FILE = "360/000.m4s";
/** @param {Site} s @param {string[]} targets */
const all = async (s, targets) =>
  Promise.all(targets.map(async (target) => (await s.ask(target)).status));
/** One line of each kind: the addresses of what it names, and those of its neighbours. @param {Site} s @returns {Promise<[kind: Kind, name: string, named: string[], neighbours: string[]][]>} */
const four = async (s) => {
  const [other, there, one] = [randomUUID(), nameOf("package"), nameOf("pass")];
  await store.putJson(`p/${other}/${there}/${FILE}`, "x");
  const [free, locked] = [`${s.free}/${FILE}`, `${s.locked}/${FILE}`];
  const pass = (/** @type {string} */ file) => targetOf(s.pass(), file);
  const mine = (/** @type {string} */ file) => targetOf(s.pass(undefined, one), file);
  const open = (/** @type {string} */ name) => targetOf(s.open(name), FILE);
  const elsewhere = targetOf(s.pass(undefined, undefined, other), `${there}/${FILE}`);
  return [
    ["pass", one, [mine(locked), mine(free)], [pass(locked), pass(free), open(s.free)]],
    ["free", s.free, [open(s.free)], [open(s.locked), pass(free)]],
    ["package", s.locked, [pass(locked), open(s.locked)], [pass(free), open(s.free), elsewhere]],
    ["drama", s.drama, [pass(free), pass(locked), open(s.free)], [elsewhere]],
  ];
};

test("VD-304.03 one line of each kind: the named drama, package, pass and free address are refused within 10 s at both suppliers, and the neighbours of each play on", async () => {
  for (const supplier of SUPPLIERS) {
    const s = await listSite(supplier);
    for (const [kind, name, named, neighbours] of await four(s)) {
      const are = async (/** @type {number} */ code) =>
        (await all(s, named)).every((status) => status === code);
      const playOn = async (/** @type {string} */ when) => {
        const codes = new Set(await all(s, neighbours));
        assert.deepEqual([...codes], [200], `${supplier} ${kind} ${when}`);
      };
      assert.ok(await are(200), `${supplier} ${kind}: it plays`);
      await addLines(kind, [name]);
      const took = await refusedAfter(() => are(403));
      console.log(JSON.stringify({ evidence: "VD-304.03", supplier, kind, took_ms: took }));
      assert.ok(took < 10_000, `${supplier} ${kind}: ${took} ms`);
      await playOn("on the list");
      await dropLines(kind, [name]);
      await refusedAfter(() => are(200));
      await playOn("off the list");
    }
    await s.stop();
  }
});

test("VD-304.03 an order by hand reaches the supplier's own list while our database is dead, and stays when the worker is back", async () => {
  const s = await listSite("cloudfront");
  await s.stop(); // from here on nobody reads our table
  const named = [targetOf(s.pass(), `${s.locked}/${FILE}`)];
  assert.deepEqual(await all(s, named), [200]);
  const { blockNow } = await built("apps/worker/dist/src/safety/outside.js");
  const order = { kind: "drama", name: s.drama, hours: 24, by: "duty.officer", why: "order 12" };
  const shelf = { list: () => Promise.resolve([]), putJson: () => Promise.resolve() }; // the file goes nowhere
  await blockNow(shelf, order, s.list);
  assert.deepEqual(await all(s, named), [403]);
  const { sendLines } = await listParts();
  await sendLines(worker, s.list);
  assert.deepEqual(await all(s, named), [403], "a line that our table does not know stays");
});

test("VD-304.03 every call to the supplier's list is signed the way it asks, and one with a wrong secret changes nothing", async () => {
  await listParts();
  const { signingKey } = await built("apps/worker/dist/src/edge/sign.js");
  // The supplier's own published example (aws-c-auth, aws-signing-test-suite/v4a): this login has this public key.
  const secret = ["wJalrXUtnFEMI", "K7MDENG+bPxRfiCYEXAMPLEKEY"].join("/");
  const { x, y } = signingKey("AKIDEXAMPLE", secret).export({ format: "jwk" });
  assert.deepEqual(
    [x, y].map((part) => Buffer.from(part, "base64url").toString("hex")),
    [
      "b6618f6a65740a99e650b33b6b4b5bd0d43b176d721a3edfea7e7d2d56d936b1",
      "865ed22a7eadc9c5cb9d2cbaca1b3699139fedc5043dc6661864218330c8e518",
    ],
  );
  const s = await listSite("cloudfront");
  const { openList } = await listParts();
  const thief = openList({ ...s.env, EDGE_PURGE_SECRET: "another-secret-for-tests" });
  await assert.rejects(thief.change("Puts", ["drama:x"]), /answered 403/u);
  assert.deepEqual([...s.edge.list.names], []);
  assert.throws(() => openList({ ...s.env, EDGE_LIST_TARGET: "" }), /Invalid EDGE_LIST_TARGET/u);
  await s.stop();
});

test("VD-304.03 whatever happens to a call, the list ends as our table says: a lost answer, a second worker, a name that is gone", async () => {
  const s = await listSite("cloudfront");
  await s.stop();
  const { sendLines } = await listParts();
  const send = () => sendLines(worker, s.list);
  const right = async () => {
    const { ours, held } = await told();
    assert.deepEqual([...s.edge.list.names].toSorted(), ours, "the supplier's list");
    assert.deepEqual(held, ours, "what we believe of it");
  };
  const passes = Array.from({ length: 120 }, () => nameOf("pass"));
  await addLines("pass", passes);
  for (const change of [() => dropLines("pass", passes.slice(0, 70)), () => Promise.resolve()]) {
    s.edge.list.lose(); // the supplier does the work of the next call, and its answer never comes
    await assert.rejects(send());
    await send();
    await right();
    await change();
  }
  await addLines("free", [nameOf("free")]);
  await Promise.all([send(), send(), send()]);
  await right();
  await admin.query("truncate app.edge_held"); // as after a copy of the database was put back: all lines go out again
  await send();
  await right();
  await forgetLines();
});
