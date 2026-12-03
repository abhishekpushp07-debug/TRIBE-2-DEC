// Parity with the Expo app (REQ-5, REQ-6, Q-4). Run from /app/frontend: node --test scripts/__tests__/
// Fails if any generated file drifts from what mobile/ would generate now, if a token pair falls below the Expo
// contrast floor (the same 44 pairs), or if the icon map or Hindi coverage differs.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { FONT_FILES, FRONTEND, MOBILE, OUT, render } from "../gen-shared.mjs";

const web = (f) => import(pathToFileURL(join(OUT, f)).href);
const mobile = (f) => import(pathToFileURL(join(MOBILE, f)).href);

test("generated files match what mobile/ generates now (no drift, no hand edits)", async () => {
  const files = await render();
  for (const [name, body] of Object.entries(files)) {
    assert.equal(readFileSync(join(OUT, name), "utf8"), body, `${name} drifted: run node scripts/gen-shared.mjs`);
  }
  for (const f of FONT_FILES) {
    assert.ok(readFileSync(join(OUT, "fonts", f)).equals(readFileSync(join(MOBILE, "src/design/fonts", f))), `${f} drifted`);
  }
});

test("web tokens equal mobile tokens, value for value", async () => {
  const [w, m] = [await web("tokens.js"), await mobile("src/design/tokens.ts")];
  for (const k of ["palette", "space", "gutter", "radius", "type", "brandFont", "motion", "hairline", "layout", "textRoles", "backgrounds", "fillPairs", "uiRoles"]) {
    assert.deepEqual(w[k], JSON.parse(JSON.stringify(m[k])), k);
  }
});

test("Q-4: every token pair meets the Expo contrast floor in both themes (44 pairs)", async () => {
  const { contrast } = await mobile("src/design/contrast.ts");
  const { palette, textRoles, backgrounds, fillPairs, uiRoles } = await web("tokens.js");
  const out = [];
  for (const scheme of ["light", "dark"]) {
    const p = palette[scheme];
    for (const fg of textRoles) for (const bg of backgrounds) out.push({ scheme, fg, bg, min: 4.5, ratio: contrast(p[fg], p[bg]) });
    for (const [fg, bg] of fillPairs) out.push({ scheme, fg, bg, min: 4.5, ratio: contrast(p[fg], p[bg]) });
    for (const fg of uiRoles) for (const bg of backgrounds) out.push({ scheme, fg, bg, min: 3, ratio: contrast(p[fg], p[bg]) });
  }
  const failing = out.filter((x) => x.ratio < x.min);
  console.log(`contrast pairs ${out.length}, below floor ${failing.length}`);
  assert.equal(out.length, 44);
  assert.equal(failing.length, 0, JSON.stringify(failing));
});

test("REQ-6: the icon map has the same semantic names as icons.ts, each a real Lucide glyph file", async () => {
  const { iconFiles } = await web("icons.js");
  const src = readFileSync(join(MOBILE, "src/design/icons.ts"), "utf8");
  const mobileKeys = [.../export const icons = \{([\s\S]*?)\}/.exec(src)[1].matchAll(/(\w+): \w+,/g)].map((m) => m[1]);
  assert.deepEqual(Object.keys(iconFiles), mobileKeys);
  for (const [k, f] of Object.entries(iconFiles)) {
    assert.ok(src.includes(`lucide-react-native/icons/${f}"`), `${k} -> ${f} is not mobile's glyph`);
    assert.ok(existsSync(join(FRONTEND, "node_modules/lucide-react/dist/esm/icons", `${f}.mjs`)), `${f} missing in lucide-react`);
  }
  const lucideWeb = JSON.parse(readFileSync(join(FRONTEND, "node_modules/lucide-react/package.json"), "utf8")).version;
  const lucideMobile = JSON.parse(readFileSync(join(MOBILE, "node_modules/lucide-react-native/package.json"), "utf8")).version;
  assert.equal(lucideWeb, lucideMobile, "same Lucide release on both, so the glyphs are identical");
});

test("strings: same keys and values as strings.ts; every required Hindi value present", async () => {
  const [w, m] = [await web("strings.js"), await mobile("src/i18n/strings.ts")];
  assert.deepEqual(w.strings, JSON.parse(JSON.stringify(m.strings)));
  for (const k of w.requiredHindi) assert.ok(w.strings[k].hi, `missing Hindi for ${k}`);
});

test("control: a deliberately weak pair is caught", async () => {
  const { contrast } = await mobile("src/design/contrast.ts");
  assert.ok(contrast("#9A958B", "#B0ABA1") < 4.5);
});
