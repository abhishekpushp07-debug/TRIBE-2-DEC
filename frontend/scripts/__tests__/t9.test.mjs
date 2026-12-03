// 9w Q-1 (copy parity): the Devices, Sign-in methods and Profile account screens use the same string keys, the same
// server-title map and (at least) the same test IDs as their Expo sources. Read as text: the Expo files are TSX with
// React Native imports, so they can't be imported here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const mob = (f) => readFileSync(join(MOBILE, "src/features/auth", f), "utf8");
const web = (f) => readFileSync(join(FRONTEND, "src/features/auth", f), "utf8");
const PAIRS = [["devices.tsx", "devices.jsx"], ["methods.tsx", "methods.jsx"], ["account-section.tsx", "account-section.jsx"], ["manage.tsx", "manage.jsx"]];

/** String keys: t("a.b") literals, and t(`a.b.${x}`) templates as "a.b.*". */
function keys(src) {
  const lit = [...src.matchAll(/\bt\("([\w.]+)"\)/g)].map((m) => m[1]);
  const tpl = [...src.matchAll(/\bt\(`([\w.]+)\$\{/g)].map((m) => `${m[1]}*`);
  return new Set([...lit, ...tpl]);
}

/** Test IDs: testID= (Expo) / testId= or data-testid= (web), literal or template (`${x}` -> *). */
function ids(src) {
  const out = new Set();
  for (const m of src.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)) out.add((m[1] ?? m[2]).replace(/\$\{[^}]+\}/g, "*"));
  return out;
}

function titleKeys(src) {
  const body = /TITLE_KEYS = \{([\s\S]*?)\}/.exec(src)[1];
  return Object.fromEntries([...body.matchAll(/"([^"]+)":\s*"([\w.]+)"/g)].map((m) => [m[1], m[2]]));
}

test("each new web screen uses exactly the string keys of its Expo screen, and every key exists in en and hi", () => {
  for (const [m, w] of PAIRS) {
    assert.deepEqual([...keys(web(w))].sort(), [...keys(mob(m))].sort(), `${w} vs ${m}`);
    for (const k of keys(mob(m))) {
      const matches = k.endsWith("*") ? Object.keys(strings).filter((s) => s.startsWith(k.slice(0, -1))) : [k];
      assert.ok(matches.length > 0, k);
      for (const s of matches) assert.ok(strings[s]?.en && strings[s]?.hi, s);
    }
  }
});

test("server problem titles map to the same string keys as Expo (manage.tsx TITLE_KEYS)", () => {
  assert.deepEqual(titleKeys(web("manage.jsx")), titleKeys(mob("manage.tsx")));
  assert.equal(Object.keys(titleKeys(mob("manage.tsx"))).length, 5);
});

test("every Expo test ID of the new screens exists on the web", () => {
  for (const [m, w] of PAIRS) {
    const missing = [...ids(mob(m))].filter((id) => !ids(web(w)).has(id));
    assert.deepEqual(missing, [], `${w} lacks ${missing}`);
  }
});
