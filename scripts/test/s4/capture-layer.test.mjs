import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const capture = resolve("scripts/p001/capture-layer.ts");
const compareTool = resolve("scripts/p001/compare-layers.ts");
const output = "worker.jsonl";
const nested =
  'describe("लेयर › A", () => {test("works | ok",()=>{ console.log("hidden output"); });});';
const failed = 'test("old failure", () => { throw Error("hidden failure details"); });';
const passed = 'test("works", () => {});';
const refused = {
  code: 2,
  stdout: "",
  stderr: "Capture rejected. Use complete tests and a fresh destination.\n",
};

/**
 * @param {string} cwd
 * @param {string[]} args
 * @returns {Promise<{code:number|string, stdout:string, stderr:string}>}
 */
function invoke(cwd, args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((resolveRun) => {
    execFile(process.execPath, args, { cwd, env }, (failure, stdout, stderr) => {
      const code = failure === null ? 0 : (failure.code ?? -1);
      resolveRun({ code, stdout, stderr });
    });
  });
}

/** @param {import("node:test").TestContext} t */
async function setup(t) {
  await assert.doesNotReject(stat(capture), "The layer capture command is required");
  const dir = await mkdtemp(join(tmpdir(), "layer-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dest = join(dir, "before");
  const report = join(dest, output);
  await mkdir(dest);
  /** @param {string} file @param {string} code */
  const save = (file, code) =>
    writeFile(join(dir, file), 'import {test,describe} from "node:test";\n' + code);
  /** @param {string[]} args */
  const run = (...args) => invoke(dir, [capture, ...args]);
  return { dir, dest, report, save, run };
}

test("R5d complete layer keeps full paths, drops output and refuses replacement", async (t) => {
  const f = await setup(t);
  await Promise.all([f.save("one.mjs", nested), f.save("two.mjs", failed)]);
  const args = ["before", "worker", "one.mjs", "two.mjs"];
  const result = await f.run(...args);
  assert.equal(result.code, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { layer: "worker", tests: 2, suites: 1, failed: 1 });
  assert.equal(result.stderr, "");
  const text = await readFile(f.report, "utf8");
  assert.ok(text.includes('["लेयर › A","works | ok"]'));
  assert.ok(text.includes('["old failure"]'));
  assert.doesNotMatch(text, /hidden|duration_ms|message|stack/u);
  assert.equal((await stat(f.report)).mode & 0o777, 0o600);
  assert.deepEqual(await f.run("--check", "before", "worker"), result);
  assert.deepEqual(await f.run(...args), refused);
  assert.equal(await readFile(f.report, "utf8"), text);
  assert.deepEqual(await readdir(f.dest), [output]);
});

for (const [reason, code] of Object.entries({
  empty: "",
  earlyExit: "process.exit(0)",
  repeated: passed + passed,
  skipped: 'test("skipped",{skip:true},()=>{});',
  pending: 'test("pending",{todo:true},()=>{});',
  sensitive: 'test("test" + "@" + "example.org",()=>{});',
})) {
  test(`R5d refuses an incomplete or private layer — ${reason}`, async (t) => {
    const f = await setup(t);
    await Promise.all([f.save("ok.mjs", passed), f.save("other.mjs", code)]);
    assert.deepEqual(await f.run("before", "worker", "ok.mjs", "other.mjs"), refused);
    assert.deepEqual(await readdir(f.dest), []);
  });
}

test("R5d detects lost whole records and altered names", async (t) => {
  const f = await setup(t);
  await f.save("a.mjs", nested);
  const result = await f.run("before", "worker", "a.mjs");
  assert.equal(result.code, 0, result.stderr);
  const text = await readFile(f.report, "utf8");
  await writeFile(f.report, text.replace("works", "wrong"));
  assert.deepEqual(await f.run("--check", "before", "worker"), refused);
  await writeFile(f.report, text.split("\n").slice(1).join("\n"));
  assert.deepEqual(await f.run("--check", "before", "worker"), refused);
});

test("R5d verified comparison binds all five receipts to their layers", async (t) => {
  const f = await setup(t);
  const layers = ["harness", "api-unit", "mobile-unit", "worker", "api-integration"];
  await f.save("tiny.mjs", passed);
  await mkdir(join(f.dir, "after"));
  await Promise.all(
    layers.map(async (layer) => {
      const result = await f.run("before", layer, "tiny.mjs");
      assert.equal(result.code, 0, result.stderr);
      const name = layer + ".jsonl";
      await copyFile(join(f.dest, name), join(f.dir, "after", name));
    }),
  );
  const compare = () => invoke(f.dir, [compareTool, "--captured", "before", "after"]);
  const same = await compare();
  assert.equal(same.code, 0, same.stderr);
  assert.deepEqual(JSON.parse(same.stdout), { before: 5, after: 5, inherited: [], changes: [] });
  await copyFile(f.report, join(f.dir, "after", "api-unit.jsonl"));
  assert.deepEqual(await compare(), {
    code: 2,
    stdout: "",
    stderr: "Invalid after api-unit report. Regenerate this layer.\n",
  });
});

test("R5d existing evidence prevents a second run before any test starts", async (t) => {
  const f = await setup(t);
  await writeFile(f.report, "existing");
  await f.save(
    "marker.mjs",
    'import {writeFile} from "node:fs/promises"; test("run", async () => {await writeFile("ran","yes")});',
  );
  assert.deepEqual(await f.run("before", "worker", "marker.mjs"), refused);
  assert.equal((await readdir(f.dir)).includes("ran"), false);
});
