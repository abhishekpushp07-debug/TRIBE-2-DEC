// VD-209: a tool that opens a stranger's file runs without network, keys or time to spare, and always ends.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { before, test } from "node:test";
import { scratch } from "../dist/test/media/files.js";

const dir = await scratch("cage");
before(() => {
  assert.ok(existsSync(new URL("../src/media/cage.ts", import.meta.url)), "the cage exists");
});
const LIMITS = { cpuS: 20, wallS: 20, memoryMb: 1500, fileMb: 50 };
const ENDLESS = ["-f", "lavfi", "-i", "testsrc2=size=640x360"];

/** @param {string[]} args @param {{ cpuS?: number, wallS?: number, memoryMb?: number, fileMb?: number }} [tight] @param {AbortSignal} [signal] */
async function run(args, tight = {}, signal) {
  const { caged } = await import("../dist/src/media/cage.js");
  const started = performance.now();
  const result = await caged({
    tool: "ffmpeg",
    args: ["-nostdin", "-v", "error", ...args],
    dir,
    limits: { ...LIMITS, ...tight },
    signal,
  }).then(
    ({ stdout }) => ({ kind: "ok", stdout }),
    (/** @type {unknown} */ e) => ({
      kind: e instanceof Error && "kind" in e ? e.kind : String(e),
      stdout: "",
    }),
  );
  return { ...result, seconds: (performance.now() - started) / 1000 };
}

test("VD-209 the tool sees one environment name, never the worker's keys", async () => {
  process.env.CAGE_CANARY = "canary";
  const { stdout } = await run(
    "-f data -i /proc/self/environ -map 0 -c copy -f data pipe:1".split(" "),
  );
  assert.match(stdout, /^PATH=[^\0]+\0?$/);
});

test("VD-209 time, processor, memory, file size and output each end the run", async () => {
  const wall = await run(["-re", ...ENDLESS, "-f", "null", "-"], { wallS: 1 });
  assert.equal(wall.kind, "limit");
  assert.ok(wall.seconds < 3, `ended after ${wall.seconds} s`);
  assert.equal((await run([...ENDLESS, "-f", "null", "-"], { cpuS: 1 })).kind, "limit");
  assert.notEqual(
    (await run([...ENDLESS, "-t", "1", "-f", "null", "-"], { memoryMb: 60 })).kind,
    "ok",
  );
  assert.equal(
    (await run([...ENDLESS, "-f", "rawvideo", "-y", "big.raw"], { fileMb: 1 })).kind,
    "limit",
  );
  assert.equal((await run([...ENDLESS, "-f", "rawvideo", "pipe:1"])).kind, "limit");
});

test("VD-209 a lost lease stops the tool at once", async () => {
  const lost = new AbortController();
  setTimeout(() => {
    lost.abort();
  }, 300);
  const { kind, seconds } = await run([...ENDLESS, "-f", "null", "-"], {}, lost.signal);
  assert.equal(kind, "stopped");
  assert.ok(seconds < 2);
});

test("VD-209 a playlist cannot read a file of ours or call out", async () => {
  const { source } = await import("../dist/src/media/cage.js");
  let calls = 0;
  const server = createServer((_, res) => {
    calls++;
    res.end("x");
  });
  await new Promise((ok) =>
    server.listen(0, "127.0.0.1", () => {
      ok(null);
    }),
  );
  const address = server.address();
  const port = typeof address === "object" ? address?.port : 0;
  const [secret, list] = [join(dir, "secret.ts"), join(dir, "evil.mp4")];
  await writeFile(secret, "SECRET");
  await writeFile(
    list,
    `#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nhttp://127.0.0.1:${String(port)}/a.ts\n#EXTINF:1,\nfile://${secret}\n`,
  );
  for (const demuxer of ["mov", "matroska"]) {
    const { kind } = await run([...source(demuxer, list), "-f", "null", "-"]);
    assert.equal(kind, "exit", demuxer);
  }
  // Even told to read playlists, the tool may not open a connection.
  assert.equal((await run([...source("hls", list), "-f", "null", "-"])).kind, "exit");
  assert.equal(calls, 0);
  server.close();
});

test("VD-209 the tool is not the worker: another user, no way to more rights, no network", async () => {
  if (process.getuid?.() !== 0) return; // only root can hand the tool to another user
  const seen = await run("-f data -i /proc/self/status -map 0 -c copy -f data pipe:1".split(" "));
  assert.match(seen.stdout, /^Uid:\s+65534\s+65534\s+65534/m);
  assert.match(seen.stdout, /^CapEff:\s+0+$/m);
  assert.match(seen.stdout, /^NoNewPrivs:\s+1$/m);
  const net = await run("-f data -i /proc/self/net/dev -map 0 -c copy -f data pipe:1".split(" "));
  assert.deepEqual(
    net.stdout.match(/^\s*\w+(?=:)/gm)?.map((name) => name.trim()),
    ["lo"],
  );
  await run([...ENDLESS, "-frames:v", "1", "-y", "/etc/planted.png"]);
  assert.equal(existsSync("/etc/planted.png"), false);
});
