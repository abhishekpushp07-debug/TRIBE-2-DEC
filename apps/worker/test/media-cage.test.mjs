// VD-209: a tool that opens a stranger's file runs without network, keys or time to spare, and always ends.
import assert from "node:assert/strict";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { caged, jobFolder, source, toolFolder } from "../dist/src/media/cage.js";
import { scratch } from "../dist/test/media/files.js";

const dir = await scratch("cage");
const LIMITS = { cpuS: 20, wallS: 20, memoryMb: 1500, fileMb: 50 };
const ENDLESS = ["-f", "lavfi", "-i", "testsrc2=size=640x360"];

/** @param {string[]} args @param {{ cpuS?: number, wallS?: number, memoryMb?: number, fileMb?: number }} [tight] @param {AbortSignal} [signal] */
async function run(args, tight = {}, signal) {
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

const ROOT = process.getuid?.() === 0;
/** No test is ever skipped here (D-177), and a pass would be untrue: without root these fail and say why. */
const needsRoot = () => {
  assert.ok(ROOT, "not shown on this machine: only root can hand a tool to another user");
};

test("VD-209 the tool is not the worker: a user of its own, no way to more rights, no network", async () => {
  needsRoot();
  const seen = await run("-f data -i /proc/self/status -map 0 -c copy -f data pipe:1".split(" "));
  const user = /^Uid:\s+(\d+)\s+(\d+)\s+(\d+)/m.exec(seen.stdout)?.slice(1);
  const { uid } = await stat(dir);
  assert.deepEqual(
    user,
    Array.from({ length: 3 }, () => String(uid)),
  );
  assert.ok(uid > 65_535, "not a user that anything else on the machine runs as");
  assert.match(seen.stdout, /^CapEff:\s+0+$/m);
  assert.match(seen.stdout, /^NoNewPrivs:\s+1$/m);
  const net = await run("-f data -i /proc/self/net/dev -map 0 -c copy -f data pipe:1".split(" "));
  assert.deepEqual(
    net.stdout.match(/^\s*\w+(?=:)/gm)?.map((name) => name.trim()),
    ["lo"],
  );
  await run([...ENDLESS, "-frames:v", "1", "-y", "/etc/planted.png"]);
  await assert.rejects(stat("/etc/planted.png"));
});

/** @type {{ tool: any }} */
const SHELL = { tool: "sh" };
/** A shell in the cage stands in for a tool that a file took over. @param {string} job @param {string} line */
const taken = (job, line) => {
  const call = { args: ["-c", line], dir: job, limits: LIMITS };
  return caged({ ...call, ...SHELL });
};
/** A new job's folder with a master in it. @param {string} name */
async function job(name) {
  await jobFolder(join(dir, name));
  await writeFile(join(dir, name, "master"), `master of ${name}`);
  return join(dir, name);
}

test("VD-209 a taken-over tool finds, reads and changes nothing of another job", async () => {
  needsRoot();
  const [a, b] = [await job("a"), await job("b")];
  await toolFolder(join(b, "360"));
  const other = taken(b, "echo whole > 360/000.m4s; sleep 3");
  await pause(500);
  const look = `cat ${b}/master; ls ${b}; echo swapped > ${b}/360/000.m4s; ls /proc | grep -c '^[0-9]'; readlink /proc/[0-9]*/cwd`;
  const { stdout } = await taken(a, `(${look}) 2>/dev/null; cat master`);
  assert.ok(!stdout.includes("master of b") && !stdout.includes(b), stdout);
  assert.match(stdout, /master of a/, "its own file is there");
  await other;
  assert.equal(await readFile(join(b, "360", "000.m4s"), "utf8"), "whole\n");
  const users = await Promise.all(
    [a, b, join(b, "360")].map(async (path) => (await stat(path)).uid),
  );
  assert.ok(users[0] !== users[1] && users[1] === users[2], String(users));
  assert.equal((await stat(a)).mode & 0o777, 0o700);
});

test("VD-209 nothing a tool started lives on after it", async () => {
  needsRoot();
  const c = await job("c");
  await taken(c, "setsid sh -c 'sleep 1; echo late > late' >/dev/null 2>&1 & echo started");
  await pause(1500);
  assert.deepEqual(await readdir(c), ["master"]);
});

test("VD-209 a link or a pipe that a tool leaves in the job folder ends the attempt", async () => {
  await writeFile(join(dir, "private"), "of the worker");
  const plants = {
    link: `ln -s ${dir}/private strip.vtt`,
    "a link in a folder": `mkdir 270; ln -s ${dir}/private 270/index.m3u8`,
    "a linked folder": `ln -s ${dir} 540`,
    "a second name for a file": "echo x > one; ln one two",
    pipe: "mkfifo master.m3u8",
    "a link beside a failure": `ln -s ${dir}/private strip.vtt; exit 3`,
  };
  for (const [name, line] of Object.entries(plants)) {
    const end = await taken(await job(name.replaceAll(" ", "-")), line).then(() => "fine", String);
    assert.match(end, /neither a plain file nor a folder/, name);
  }
});
