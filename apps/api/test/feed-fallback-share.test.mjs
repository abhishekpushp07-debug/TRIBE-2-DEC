// VD-424.08 (plan 07): staff hear once that many viewers get the plain feed, with the share of them, and once that it is over.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";

const FILE = join(import.meta.dirname, "../dist/src/drama/feed/fallback-share.js");
/** @type {typeof import("../dist/src/drama/feed/fallback-share.js")} */
let file;
before(async () => {
  assert.equal(existsSync(FILE), true, "the share is counted");
  file = await import("../dist/src/drama/feed/fallback-share.js");
});

test("VD-424.08 one line with the share when a tenth of the feeds are plain, none while it lasts, one when it is over", () => {
  /** @type {[string, object][]} */
  const said = [];
  const share = new file.FallbackShare((msg, more) => {
    said.push([msg, more]);
  });
  /** One look after `all` answers, `plain` of them without an order. @param {number} plain @param {number} all */
  const look = (plain, all) => {
    for (let i = 0; i < all; i += 1) share.count(i < plain);
    share.look();
  };
  look(0, 100);
  look(9, 100);
  look(19, 19);
  assert.deepEqual(said, [], "a few, or a tenth of too few, wake nobody");
  look(21, 81);
  const alarm = ["feed_fallback", { share: 0.4, answers: 100 }];
  assert.deepEqual(said, [alarm], "what came before is counted with it");
  look(100, 100);
  look(60, 100);
  look(1, 1);
  assert.deepEqual(said, [alarm]);
  look(0, 99);
  look(0, 100);
  assert.deepEqual(said, [alarm, ["feed_fallback_over", { share: 0.01, answers: 100 }]]);
});
