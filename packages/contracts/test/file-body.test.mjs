// VD-217.01: a caption file goes to the server as its own bytes, so a call of the contract may have a file as its body.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ERROR_CODES } from "@tribe/policy";
import { clientFiles } from "../../../scripts/contracts/files.ts";
import { fixture } from "./fixture.ts";

test("VD-217.01 a web page sends a file as its bytes and everything else as JSON", async (t) => {
  /** @type {[string, string][]} */
  const files = [];
  assert.doesNotThrow(() => files.push(...clientFiles(fixture(), Object.keys(ERROR_CODES))));
  const folder = await mkdtemp(join(tmpdir(), "tribe-client-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const page = join(folder, "client.gen.ts");
  await writeFile(page, files.find(([path]) => path.endsWith("client.gen.ts"))?.[1] ?? "");
  const { createClient } = await import(page);
  /** @type {RequestInit[]} */
  const sent = [];
  const client = createClient("https://x.test", {
    fetch: (/** @type {string} */ _url, /** @type {RequestInit} */ init) => {
      sent.push(init);
      return Promise.resolve(Response.json({ bytes: 3 }));
    },
  });
  const body = new Blob([Uint8Array.of(0xff, 0xfe, 0)]);
  const answer = await client.putShowFile({ id: "7", body });
  await client.editShow({ id: "7", ifMatch: "2", body: { title: "नया" } });
  assert.deepEqual(answer, { kind: "value", value: { bytes: 3 } });
  assert.deepEqual(
    sent.map((init) => [new Headers(init.headers).get("content-type"), init.body]),
    [
      ["application/octet-stream", body],
      ["application/json", '{"title":"नया"}'],
    ],
  );
});
