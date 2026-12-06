// Tools row parity (REQ-14): the web link rules equal mobile's link.ts on every case.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { FRONTEND, MOBILE } from "../gen-shared.mjs";

test("rowState and safeUrl equal mobile link.ts; strings identical", async () => {
  const w = await import(pathToFileURL(join(FRONTEND, "src/features/aitools-link/link.js")).href);
  const m = await import(pathToFileURL(join(MOBILE, "src/features/aitools-link/link.ts")).href);
  assert.deepEqual(w.strings, m.strings);
  const urls = ["https://aitools.example/", " https://aitools.example/x?y=1 ", "http://aitools.example/", "https://u:p@aitools.example/",
    "javascript:alert(1)", "", "   ", null, 42, "https://", "not a url", "https://aitools.example/#frag"];
  for (const u of urls) assert.equal(w.safeUrl(u), m.safeUrl(u), String(u));
  for (const on of [true, false]) for (const link of [undefined, "error", { url: null }, ...urls.map((url) => ({ url }))]) {
    assert.deepEqual(w.rowState(on, link), m.rowState(on, link), `${on} ${JSON.stringify(link)}`);
  }
});
