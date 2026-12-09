// P006 A/S (REQ-1501, REQ-1504): the legacy Expo app is archived byte-identical, and one command switches the preview back or forward.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", "..");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });

// P001-A.SUITE R4: the tag was made on the earlier machine and never reached the shared repository, so the test reads the
// commit it named from a tracked record; where the tag does exist, it must name the same commit.
test("A legacy/mobile is byte-identical to mobile/ at the tag legacy/tribe-21-final, file for file", () => {
  const rec = join(ROOT, "legacy/tribe-21-final.json"); assert.ok(existsSync(rec), "legacy/tribe-21-final.json records the commit the tag names");
  const { tag: name, commit } = JSON.parse(readFileSync(rec, "utf8")); assert.equal(name, "legacy/tribe-21-final"); assert.match(commit, /^[0-9a-f]{40}$/);
  const tagged = spawnSync("git", ["rev-parse", "-q", "--verify", `${name}^{commit}`], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  if (tagged) assert.equal(tagged, commit, "the tag and the record name the same commit");
  const tag = git("ls-tree", "-r", commit, "mobile").trim().split("\n").map((l) => { const [meta, path] = l.split("\t"); return [path.slice("mobile/".length), meta.split(" ")[2]]; });
  assert.ok(tag.length > 100);
  const bad = tag.filter(([p, h]) => !existsSync(join(ROOT, "legacy/mobile", p)) || git("hash-object", join("legacy/mobile", p)).trim() !== h).map(([p]) => p);
  assert.deepEqual(bad, [], "every archived file matches the tag");
});

test("S mobile-switch.sh: rollback and forward plans run the same safe sequence, keep .env and node_modules, and verify", () => {
  const f = join(ROOT, "scripts", "mobile-switch.sh"); assert.ok(existsSync(f), "scripts/mobile-switch.sh exists");
  for (const dir of ["rollback", "forward"]) {
    const r = spawnSync("bash", [f, dir, "--dry-run"], { cwd: ROOT, encoding: "utf8" }); assert.equal(r.status, 0, JSON.stringify(r.stdout + r.stderr));
    const steps = r.stdout.trim().split("\n").map((l) => l.split(":")[0]);
    assert.deepEqual(steps, ["stop", "sync", "install", "start", "verify"], dir);
    assert.match(r.stdout, /keep \.env/); assert.match(r.stdout, /keep node_modules/);
  }
  assert.match(readFileSync(f, "utf8"), /legacy\/mobile/);
  assert.notEqual(spawnSync("bash", [f, "sideways"], { cwd: ROOT }).status, 0);
});

test("D the new app keeps the Android package com.emergent.tribecampus.iqrp7l and the slug, sets the tribe scheme, and has no eas.json", () => {
  const APP = process.env.MOBILE_APP_DIR || join(ROOT, "mobile"); const f = join(APP, "app.json");
  assert.ok(existsSync(f), "app.json exists"); const j = JSON.parse(readFileSync(f, "utf8")).expo;
  assert.equal(j.android?.package, "com.emergent.tribecampus.iqrp7l"); assert.equal(j.ios?.bundleIdentifier, "com.emergent.tribecampus.iqrp7l");
  assert.equal(j.slug, JSON.parse(readFileSync(join(ROOT, "legacy/mobile/app.json"), "utf8")).expo.slug); assert.equal(j.scheme, "tribe");
  assert.ok(!existsSync(join(APP, "eas.json")), "no eas.json"); assert.match(JSON.parse(readFileSync(join(APP, "package.json"), "utf8")).dependencies.expo, /^~?58\./, "Expo SDK 58");
});

// P001-A.SUITE F3: the expo-crypto check is its own test (known red, P007-A02), so the rest stays a test that must pass.
// Together the two tests assert exactly what the single test did.
const deps = () => { const APP = process.env.MOBILE_APP_DIR || join(ROOT, "mobile");
  return [JSON.parse(readFileSync(join(APP, "package.json"), "utf8")).dependencies, JSON.parse(readFileSync(join(ROOT, "legacy/mobile/package.json"), "utf8")).dependencies]; };
test("D package.json adds only i18next, react-i18next and NetInfo besides expo-crypto, pinned, on Expo SDK 58", () => {
  const [d, legacy] = deps();
  const added = Object.keys(d).filter((k) => !(k in legacy) && k !== "expo-crypto").sort(); assert.deepEqual(added, ["@react-native-community/netinfo", "i18next", "react-i18next"]);
  for (const k of ["i18next", "react-i18next"]) assert.match(d[k], /^\d+\.\d+\.\d+$/, `${k} pinned`);
  assert.equal(d.expo, legacy.expo, "the same Expo SDK as legacy");
});

test("D package.json does not add expo-crypto", () => {
  const [d, legacy] = deps(); assert.ok(!("expo-crypto" in d) || "expo-crypto" in legacy, "mobile/package.json adds expo-crypto");
});
