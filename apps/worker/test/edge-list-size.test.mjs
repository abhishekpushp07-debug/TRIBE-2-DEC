// VD-304.04: the block list never fills up. A line leaves it when it ends or is taken back, and when there are too many of them
// the dramas and packages still go in.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { DAY, HOUR, worker } from "../../../db/test/drama-lab.ts";
import {
  addLines,
  dropLines,
  listParts,
  listSite,
  nameOf,
  told,
} from "../../../db/test/list-lab.ts";

/** @typedef {import("../../../db/test/list-lab.ts").Kind} Kind */
// 2,000 lines a day and room for 400,000 bytes stand for 20,000 and 4,000,000: the bytes grow with the lines. LIST_SCALE=1 is the
// whole of it.
const SCALE = Number(process.env.LIST_SCALE ?? "10");
const ROOM = 4_000_000 / SCALE;
/** What comes every six hours, a tenth of it, each with its longest life: 500 lines, so 2,000 a day. @type {[kind: Kind, lines: number, life: number][]} */
const COMING = [
  ["pass", 400, 7 * DAY], // for downloads
  ["pass", 25, 1.5 * HOUR],
  ["free", 50, 3 * DAY],
  ["package", 24, 8 * DAY],
  ["drama", 1, 28 * DAY], // by hand
];

/** Each line and the moment by which it may leave. @typedef {Map<string, number>} Due */
/** What comes at this moment; back come the packages whose second purge the supplier confirms before the next. @param {number} now @param {Due} due */
const come = async (now, due) => {
  /** @type {string[]} */
  const sealed = [];
  for (const [kind, count, life] of COMING) {
    const names = Array.from({ length: (count * 10) / SCALE }, () => nameOf(kind));
    await addLines(kind, names, new Date(now + life));
    for (const name of names) due.set(`${kind}:${name}`, now + life);
    if (kind === "package") sealed.push(...names.slice(0, names.length / 2));
  }
  return sealed;
};
/** The files of these packages lie nowhere any more (VD-307). @param {string[]} names @param {Due} due */
const seal = async (names, due) => {
  await dropLines("package", names);
  for (const name of names) due.delete(`package:${name}`);
};

test("VD-304.04 20,000 lines a day for 30 days: the list stays under 4 MB, no line leaves it too early and none stays too long", async () => {
  const s = await listSite("cloudfront");
  await s.stop(); // the clock of this test goes by six hours a step
  const { sendLines } = await listParts();
  const { names, most } = s.edge.list;
  /** @type {Due} */
  const due = new Map();
  const start = Date.now();
  let [lines, early, late] = [0, 0, 0];
  for (let step = 0; step < 120; step++) {
    const now = start + step * 6 * HOUR;
    const before = due.size;
    const sealed = await come(now, due);
    lines += due.size - before;
    for (const [name, end] of due) if (end <= now) due.delete(name);
    assert.equal(await sendLines(worker, s.list, { at: new Date(now), room: ROOM }), 0, "all fit");
    early += [...due.keys()].filter((name) => !names.has(name)).length;
    late += names.size - due.size;
    await seal(sealed, due);
  }
  console.log(
    JSON.stringify({ evidence: "VD-304.04", scale: SCALE, lines, early, late, most: most() }),
  );
  assert.deepEqual([lines, early, late], [600_000 / SCALE, 0, 0]);
  assert.ok(most() < ROOM, `${most()} of ${ROOM} bytes`);
});

test("VD-304.04 when there are more lines than room, dramas, packages and free addresses go in and the passes that end first wait", async () => {
  const s = await listSite("cloudfront");
  await s.stop();
  const { sendLines } = await listParts();
  const soon = Array.from({ length: 60 }, () => randomBytes(8).toString("hex"));
  const later = Array.from({ length: 60 }, () => randomBytes(8).toString("hex"));
  await addLines("pass", soon, new Date(Date.now() + HOUR));
  await addLines("pass", later, new Date(Date.now() + DAY));
  const room = 100 * 23; // "pass:", 16 letters, one for the value and one that the supplier counts
  assert.equal(await sendLines(worker, s.list, { room }), 20, "twenty do not fit");
  const { names } = s.edge.list;
  assert.ok(
    later.every((name) => names.has(`pass:${name}`)),
    "those that would play longest are in",
  );
  const [pack, drama, free] = [nameOf("package"), nameOf("drama"), nameOf("free")];
  await addLines("package", [pack]);
  await addLines("drama", [drama]);
  await addLines("free", [free]);
  assert.ok((await sendLines(worker, s.list, { room })) > 20);
  for (const name of [`package:${pack}`, `drama:${drama}`, `free:${free}`])
    assert.ok(names.has(name), name);
  assert.ok(later.every((name) => names.has(`pass:${name}`)));
  await dropLines("pass", later);
  assert.equal(await sendLines(worker, s.list, { room }), 0, "and those that waited go in");
  assert.deepEqual([...names].toSorted(), (await told()).ours);
});
