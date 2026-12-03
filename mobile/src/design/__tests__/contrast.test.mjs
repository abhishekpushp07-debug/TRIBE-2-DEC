// Contrast unit test (REQ-6, Q-2): every text/icon token on every background, both themes.
// Run: node --test src/design/__tests__ src/i18n/__tests__ src/shell/__tests__
import assert from "node:assert/strict";
import { test } from "node:test";

import { contrast } from "../contrast.ts";
import { backgrounds, fillPairs, palette, textRoles, uiRoles } from "../tokens.ts";

const BODY = 4.5;
const LARGE_AND_UI = 3;

function pairs() {
  const out = [];
  for (const scheme of ["light", "dark"]) {
    const p = palette[scheme];
    for (const fg of textRoles) for (const bg of backgrounds) out.push({ scheme, fg, bg, min: BODY, ratio: contrast(p[fg], p[bg]) });
    for (const [fg, bg] of fillPairs) out.push({ scheme, fg, bg, min: BODY, ratio: contrast(p[fg], p[bg]) });
    for (const fg of uiRoles) for (const bg of backgrounds) out.push({ scheme, fg, bg, min: LARGE_AND_UI, ratio: contrast(p[fg], p[bg]) });
  }
  return out;
}

test("every token pair meets its contrast floor in both themes", () => {
  const all = pairs();
  const failing = all.filter((x) => x.ratio < x.min);
  for (const x of all) console.log(`${x.scheme.padEnd(5)} ${x.fg.padEnd(13)} on ${x.bg.padEnd(7)} ${x.ratio.toFixed(2)} (min ${x.min})`);
  console.log(`pairs ${all.length}, below floor ${failing.length}`);
  assert.equal(failing.length, 0, JSON.stringify(failing));
});

test("control: a deliberately weak pair is caught", () => {
  assert.ok(contrast("#9A958B", "#B0ABA1") < BODY);
});

test("light page is not pure white and dark ground is not pure black", () => {
  assert.notEqual(palette.light.ground.toUpperCase(), "#FFFFFF");
  assert.notEqual(palette.dark.ground, "#000000");
  assert.notEqual(palette.dark.textPrimary.toUpperCase(), "#FFFFFF");
});
