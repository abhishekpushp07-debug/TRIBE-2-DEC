// Tribe 12 P4 parity (REQ-14/16, REQ-1, REQ-8): the web client-build store equals mobile client-build.ts on every event
// sequence; the update strings exist in en and hi; every fetch that sends the app version also says the platform; and
// docs/contracts/web-use.json declares exactly the endpoints the web source calls.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { webStrings } from "../../src/i18n/web-strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const w = await import(pathToFileURL(join(FRONTEND, "src/features/auth/client-build.js")).href);
const m = await import(pathToFileURL(join(MOBILE, "src/features/auth/client-build.ts")).href);
const SRC = join(FRONTEND, "src");

test("client-build: same state and notice as mobile after every event, across sequences", () => {
  const events = [["r", 200, undefined, false], ["r", 200, undefined, true], ["r", 426, "upgrade_required", false],
    ["r", 426, "other", false], ["r", 503, "endpoint_fenced", true], ["d"]];
  let n = 0;
  for (let a = 0; a < events.length; a++)
    for (let b = 0; b < events.length; b++)
      for (let c = 0; c < events.length; c++) {
        w.resetClientBuild();
        m.resetClientBuild();
        const fired = { w: 0, m: 0 };
        const off = [w.subscribeClientBuild(() => fired.w++), m.subscribeClientBuild(() => fired.m++)];
        for (const e of [events[a], events[b], events[c]]) {
          for (const mod of [w, m]) (e[0] === "d" ? mod.dismissDeprecation() : mod.noteResponse(e[1], e[2], e[3]));
          assert.deepEqual(w.getClientBuild(), m.getClientBuild());
          assert.equal(w.showDeprecationNotice(), m.showDeprecationNotice());
          n++;
        }
        assert.equal(fired.w, fired.m);
        off.forEach((f) => f());
      }
  assert.equal(n, 6 ** 3 * 3);
});

test("update strings: shared title, notice and dismiss in en and hi; web-only body and Reload in en and hi, no final period", () => {
  for (const k of ["update.title", "update.notice", "update.dismiss"]) assert.ok(strings[k]?.en && strings[k]?.hi, k);
  assert.equal(strings["update.title"].en, "Update Tribe to keep going");
  for (const [k, e] of Object.entries(webStrings)) {
    assert.ok(e.en && e.hi, k);
    for (const s of [e.en, e.hi]) assert.ok(!/[.।]$/.test(s), `${k} ends with a period`);
  }
});

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? (d.name === "generated" ? [] : files(join(dir, d.name)))
    : /\.(js|jsx)$/.test(d.name) ? [join(dir, d.name)] : []));
}

test("every fetch that sends x-tribe-app-version also sends x-tribe-platform: web", () => {
  const sites = files(SRC).flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => l.includes('"x-tribe-app-version":')).map((l) => [f, l]));
  assert.equal(sites.length, 3);
  for (const [f, l] of sites) assert.match(l, /"x-tribe-platform": "web"/, f);
});

test("web-use.json declares exactly the endpoints the web source calls (method + path)", () => {
  const use = JSON.parse(readFileSync(join(FRONTEND, "..", "docs/contracts/web-use.json"), "utf8"));
  assert.equal(use.client, "web");
  const declared = new Set([...use.uses, ...(use.unchecked ?? [])].map((u) => `${u.method} ${u.path}`));
  const called = new Set();
  for (const f of files(SRC)) {
    const s = readFileSync(f, "utf8");
    for (const x of s.matchAll(/\b(?:call|authed)\(\s*(?:"([^"]+)"|`([^`]+)`)(?:\s*,\s*\{[^}]*?method:\s*"(\w+)")?/g)) {
      const full = (x[1] ?? x[2]).split("?")[0];
      if (full.startsWith("/api/")) { // T17-C1: full paths (profile, storage) are checked like the rest
        called.add(`${x[3] ?? "GET"} ${full.replace(/\$\{enc\((?:[\w.]+\.)?(\w+)\)\}/g, (_, v) => `{${v === "assetId" ? "asset_id" : v}}`)}`);
        continue;
      }
      const path = (x[1] ?? x[2]).split("?")[0].replace(/\$\{[^}]*(after|cursor)[^}]*\}/, "").replace(/\$\{encodeURIComponent\((\w+)\)\}/, (_, v) => `{${v === "id" ? (f.includes("methods") ? "method_id" : "session_id") : v}}`);
      if (path.includes("${")) continue; // the generic helpers (`${path}`) themselves
      called.add(`${x[3] ?? "GET"} /api/v1/auth${path}`);
    }
    for (const x of s.matchAll(/fetch\(`\$\{[^}]+\}(\/api\/v1\/[\w/-]+)`/g)) called.add(`GET ${x[1]}`);
    for (const x of s.matchAll(/\b(?:call|authed)\(\w+ \? `(\/[\w/-]+)\?/g)) called.add(`GET ${x[1].startsWith("/api/") ? "" : "/api/v1/auth"}${x[1]}`); // paged GET (18w-a: full paths too)
  }
  assert.deepEqual([...called].sort(), [...declared].sort());
});
