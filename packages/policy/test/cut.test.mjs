// VD-215.07: which part of a picture becomes its cover. The worker, the phone and the web page cut by one rule, and the phone's
// own copy of it holds to the same examples: cuts.json.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import * as policy from "../dist/index.js";

/** @typedef {{ picture: [number, number], cut: { x: number, y: number, zoom: number }, part: { x: number, y: number, w: number, h: number } }} Example */
/** @type {Example[]} */
const examples = JSON.parse(readFileSync(join(import.meta.dirname, "cuts.json"), "utf8"));
/** @param {Example} example */
const partOf = ({ picture: [width, height], cut }) => {
  assert.equal(typeof policy.partOf, "function", "the rule is there");
  return policy.partOf({ width, height }, cut);
};

test("VD-215.07 nine points of a very wide, a very narrow and a tiny picture: 27 cuts as large as can be, all inside", () => {
  const plain = examples.slice(0, 27);
  assert.equal(new Set(plain.map(({ picture }) => picture.join())).size, 3);
  assert.equal(new Set(plain.map(({ cut }) => `${cut.x} ${cut.y}`)).size, 9);
  for (const example of plain) {
    const { x, y, w, h } = partOf(example);
    const [width, height] = example.picture;
    const which = JSON.stringify(example);
    assert.ok(Math.min(x, y, width - x - w, height - y - h) >= 0, `inside ${which}`);
    assert.equal(Math.min(width - w, height - h), 0, `nothing larger fits ${which}`);
    assert.ok(Math.abs(w / h - 9 / 16) < 1 / h, `9 to 16 ${which}`);
    const [px, py] = [example.cut.x * width, example.cut.y * height];
    assert.ok(Math.min(px - x, x + w - px, py - y, y + h - py) >= 0, `holds its point ${which}`);
  }
});

test("VD-215.07 the shared examples hold here; the phone's test reads the same file", () => {
  assert.equal(examples.length, 36);
  for (const example of examples)
    assert.deepEqual(partOf(example), example.part, JSON.stringify(example));
});

test("VD-821.09 a nearer cut is smaller by its zoom, stays inside and keeps its point in the middle where it can", () => {
  const picture = { width: 3000, height: 4000 };
  let last = Infinity;
  for (const zoom of [1, 1.5, 2, 3, 4]) {
    const { x, y, w, h } = partOf({
      picture: [3000, 4000],
      cut: { x: 0.5, y: 0.5, zoom },
      part: { x: 0, y: 0, w: 0, h: 0 },
    });
    assert.equal(w, Math.floor(2250 / zoom));
    assert.ok(w < last);
    last = w;
    assert.ok(Math.abs(x + w / 2 - picture.width / 2) <= 1);
    assert.ok(Math.abs(y + h / 2 - picture.height / 2) <= 1);
  }
});
