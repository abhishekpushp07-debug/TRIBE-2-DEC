// Navigation registry test (REQ-9, REQ-10, REQ-16). Run: node --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_TABS, NAV_REGISTRY_VERSION, defineTabs, tabStatus, tabs, visibleTabs } from "../registry.ts";

test("exactly five tabs in the fixed order", () => {
  assert.equal(NAV_REGISTRY_VERSION, 1);
  assert.equal(tabs.length, MAX_TABS);
  assert.deepEqual(tabs.map((t) => t.id), ["home", "colleges", "tribes", "connections", "create"]);
  assert.deepEqual(tabs.map((t) => t.kind), ["destination", "destination", "destination", "destination", "action"]);
});

test("a sixth tab is refused", () => {
  const sixth = { id: "extra", kind: "destination", route: "/extra", labelKey: "tab.home", icon: tabs[0].icon, enabled: true };
  assert.throws(() => defineTabs([...tabs, sixth]), /6 tabs refused/);
});

test("the registry is frozen", () => {
  assert.throws(() => tabs.push(tabs[0]));
  assert.throws(() => { tabs[0].enabled = false; });
});

test("a switched-off tab disappears from the bar and its deep link is unavailable", () => {
  const off = defineTabs(tabs.map((t) => (t.id === "tribes" ? { ...t, enabled: false } : t)));
  assert.deepEqual(visibleTabs(off).map((t) => t.id), ["home", "colleges", "connections", "create"]);
  assert.equal(tabStatus("tribes", off), "unavailable");
  assert.equal(tabStatus("tribes"), "show");
  assert.equal(tabStatus("create"), "unavailable"); // an action is never a destination
  assert.equal(tabStatus("does-not-exist"), "unavailable");
});

test("actions have no route and destinations do", () => {
  assert.throws(() => defineTabs([{ ...tabs[4], route: "/create" }]), /mismatch/);
});

test("one icon family: every icon is a semantic key from src/design/icons.ts, and nothing imports expo-symbols", async () => {
  const { readFileSync, readdirSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../../../", import.meta.url).pathname;
  const map = readFileSync(join(root, "src/design/icons.ts"), "utf8");
  const keys = new Set([...map.matchAll(/^\s{2}([a-z]+): [A-Z]\w+,$/gm)].map((m) => m[1]));
  for (const t of tabs) assert.ok(keys.has(t.icon), t.icon);
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|mjs)$/.test(f)) files.push(p);
  });
  walk(join(root, "app")); walk(join(root, "src"));
  const offenders = files.filter((f) => !f.endsWith(".test.mjs") && /from "expo-symbols"|lucide-react-native/.test(readFileSync(f, "utf8")) && !f.endsWith("src/design/icons.ts"));
  assert.deepEqual(offenders, []);
});
