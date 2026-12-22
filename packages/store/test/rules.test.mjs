// VD-201.07 and .08: the two rules of the bucket, on the strict double or on a real S3 server with the edge's account.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { openStore } from "../dist/src/index.js";
import { front } from "../dist/test/front.js";

const HOME = "https://studio.example.invalid";
/** @type {typeof import("../dist/src/rules.js")} */
let rules;
/** @type {import("../dist/test/front.js").Front} */
let door;
/** @type {string} */
let folder;
before(async () => {
  const made = new URL("../dist/src/rules.js", import.meta.url);
  assert.ok(existsSync(made), "the bucket rules exist");
  rules = await import("../dist/src/rules.js");
  door = await front();
  folder = await mkdtemp("/tmp/rules-");
});
after(async () => {
  door.close();
  await rm(folder, { recursive: true });
});
const wanted = () => ({ edge: door.edge.STORE_KEY_ID, origins: [HOME] });
/** What a browser on this page is told before it sends a part. @param {string} origin @param {string} method */
async function preflight(origin, method) {
  const headers = {
    origin,
    "access-control-request-method": method,
    "access-control-request-headers": "content-type,x-amz-checksum-sha256",
  };
  const address = `${door.env.STORE_ENDPOINT}/${door.env.STORE_BUCKET}/m/drama/film`;
  const reply = await fetch(address, { method: "OPTIONS", headers });
  await reply.arrayBuffer();
  return reply.headers.get("access-control-allow-origin");
}

test("VD-201 only our own web origins may send parts, and a second set-up changes nothing", async () => {
  assert.equal(await preflight(HOME, "PUT"), null, "closed before the set-up");
  assert.equal(await rules.setRules(door.env, wanted()), 2);
  assert.equal(await rules.setRules(door.env, wanted()), 0);
  assert.equal(await preflight(HOME, "PUT"), HOME);
  assert.equal(await preflight("https://other.example.invalid", "PUT"), null);
  assert.equal(await preflight(HOME, "DELETE"), null);
  const moved = { ...wanted(), origins: ["https://new.example.invalid"] };
  assert.equal(await rules.setRules(door.env, moved), 1);
  assert.equal(await preflight(HOME, "PUT"), null, "an origin that was taken off is closed");
});

test("VD-201 the edge's key opens packages, covers and its block list, never a master; a guest opens nothing", async () => {
  await rules.setRules(door.env, wanted());
  const [ours, edge] = [openStore(door.env), openStore(door.edge)];
  assert.ok(ours && edge);
  const [master, segment] = ["m/drama/film", "p/drama/pack/1.m4s"];
  const [open, shut] = [
    [segment, "c/drama/pack/1.jpg", "edge/blocked.json"],
    [master, "outside/1.jsonl", "edge/other.json"],
  ];
  const file = folder + "/file";
  await writeFile(file, "x");
  for (const key of [...open, ...shut]) await ours.put(key, file, "video/mp4");
  for (const key of open) await assert.doesNotReject(edge.get(key, folder + "/got"), key);
  for (const key of shut)
    await assert.rejects(edge.get(key, folder + "/got"), /AccessDenied/u, key);
  await assert.rejects(edge.list("p/drama/"), /AccessDenied/u);
  await assert.rejects(edge.put(segment, file, "video/mp4"), /AccessDenied/u);
  await assert.rejects(edge.remove("p/drama/pack/"), /AccessDenied/u);
  for (const key of [master, segment, "m/drama/guess"]) {
    const reply = await fetch(`${door.env.STORE_ENDPOINT}/${door.env.STORE_BUCKET}/${key}`);
    await reply.arrayBuffer();
    assert.equal(reply.status, 403, key);
  }
});

test("VD-201 the set-up script changes the rules once, and refuses a list that is empty or not ours", async () => {
  const fresh = await front();
  after(fresh.close);
  /** @param {string[]} args */
  const run = (...args) => {
    const script = new URL("../dist/src/rules.js", import.meta.url).pathname;
    return new Promise((done) => {
      const child = spawn(process.execPath, [script, ...args], { env: fresh.env });
      let said = "";
      child.stdout.on("data", (chunk) => (said += String(chunk)));
      child.on("close", (code) => {
        done([code, said.trim()]);
      });
    });
  };
  const edge = fresh.edge.STORE_KEY_ID;
  for (const wrong of [[], ["http://a.example.invalid"], [HOME, HOME + "/page"]]) {
    assert.deepEqual(await run(edge, ...wrong), [1, ""]);
  }
  assert.deepEqual(await run(edge, HOME), [0, "2 rules changed"]);
  assert.deepEqual(await run(edge, HOME), [0, "0 rules changed"]);
});
