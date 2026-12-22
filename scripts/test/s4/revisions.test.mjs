import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const capture = resolve("scripts/p001/capture-layer.ts");
const compare = resolve("scripts/p001/compare-layers.ts");
const sample = 'import {test} from "node:test"; test("same", () => {});\n';
const validators = "node --test packages/validators/dist/*.test.js";
const expo =
  validators +
  " mobile/src/core/dist/core/*.test.js && node scripts/mobile-lint.mjs mobile > /dev/null";
const archive = "legacy/emergent-v1/mobile/src/core/app.test.ts";
const validatorOutput = "packages/validators/dist/schema.test.js";
const compiled = "apps/worker/dist/test/a.test.js";
const source = "apps/worker/test/a.test.ts";
const rejected = {
  code: 2,
  stdout: "",
  stderr: "Capture rejected. Use complete tests and a fresh destination.\n",
};

/** @param {string} cwd @param {string} script @param {string[]} args
 * @returns {Promise<{code: number|string, stdout:string, stderr:string}>} */
function invoke(cwd, script, args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((finish) => {
    execFile(process.execPath, [script, ...args], { cwd, env }, (error, stdout, stderr) => {
      finish({ code: error === null ? 0 : (error.code ?? -1), stdout, stderr });
    });
  });
}

/** @param {import("node:test").TestContext} t */
async function setup(t) {
  const cwd = await mkdtemp(join(tmpdir(), "s4-inputs-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  /** @param {string} file @param {string} body */
  async function put(file, body) {
    const target = join(cwd, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
  }
  /** @param {string[]} args */
  const git = (...args) =>
    promisify(execFile)(
      "git",
      ["-c", "user.name=Local", "-c", "user.email=test@localhost", ...args],
      { cwd },
    );
  async function commit() {
    await git("add", ".");
    await git("commit", "--quiet", "-m", "local input fixture");
    return (await git("rev-parse", "HEAD")).stdout.trim();
  }
  await git("init", "-q");
  await put(".gitignore", "dist/\nbefore/\nafter/\n");
  /** @param {string} script */
  async function mobileScript(script) {
    /** @type {unknown} */
    const pkg = JSON.parse(await readFile("package.json", "utf8"));
    assert.ok(pkg !== null && typeof pkg === "object" && "scripts" in pkg);
    assert.ok(pkg.scripts !== null && typeof pkg.scripts === "object");
    Object.assign(pkg.scripts, { "test:mobile-unit": script });
    await put("package.json", JSON.stringify(pkg));
  }
  await mobileScript(expo);
  await put(source, sample);
  await put(compiled, sample);
  /** @param {string[]} args */
  const run = (...args) => invoke(cwd, capture, args);
  return { cwd, run, put, commit, mobileScript };
}

test("R5e records the tracked source selection and guards the complete runtime input", async (t) => {
  const f = await setup(t);
  const first = await f.commit();
  const result = await f.run("--revision", first, "before", "worker");
  assert.equal(result.code, 0, result.stderr);
  const text = await readFile(join(f.cwd, "before/worker.jsonl"), "utf8");
  assert.ok(text.includes(first));
  assert.ok(text.includes('"files":["' + compiled + '"]'));
  assert.deepEqual(await f.run("--check-revision", first, "before", "worker"), result);
  await f.put(compiled, sample + "// Different output bytes\n");
  assert.deepEqual(await f.run("--check-revision", first, "before", "worker"), rejected);
});

test("R5e refuses caller file lists, abbreviated revisions and tracked edits", async (t) => {
  const f = await setup(t);
  const first = await f.commit();
  const args = ["--revision", first, "before", "worker"];
  assert.deepEqual(await f.run(...args, compiled), rejected);
  assert.deepEqual(await f.run("--revision", first.slice(0, 12), "before", "worker"), rejected);
  await f.put(source, sample + "// dirty\n");
  assert.deepEqual(await f.run(...args), rejected);
});

test("R5e refuses a missing built file and a stale extra test", async (t) => {
  const f = await setup(t);
  await f.put("apps/worker/test/b.test.ts", sample);
  const first = await f.commit();
  const args = ["--revision", first, "before", "worker"];
  assert.deepEqual(await f.run(...args), rejected);
  await f.put("apps/worker/dist/test/b.test.js", sample);
  await f.put("apps/worker/dist/test/old.test.js", sample);
  assert.deepEqual(await f.run(...args), rejected);
});

test("R5e refuses a hidden file outside the npm glob", async (t) => {
  const f = await setup(t);
  await f.put("apps/worker/test/.extra.test.ts", sample);
  await f.put("apps/worker/dist/test/.extra.test.js", sample);
  assert.deepEqual(await f.run("--revision", await f.commit(), "before", "worker"), rejected);
});

test("R5e refuses an aliased test and a command outside the selection rules", async (t) => {
  const f = await setup(t);
  const first = await f.commit();
  const output = join(f.cwd, compiled);
  await rm(output);
  await symlink(join(f.cwd, source), output);
  assert.deepEqual(await f.run("--revision", first, "before", "worker"), rejected);
  await rm(output);
  await f.put(compiled, sample);
  await f.put("package.json", '{"type":"module","scripts":{"test:worker":"node --test no.js"}}');
  assert.deepEqual(await f.run("--revision", await f.commit(), "before", "worker"), rejected);
});

test("R5e rechecks all selected bytes after the tests finish", async (t) => {
  const f = await setup(t);
  await f.put(
    compiled,
    sample +
      'import {appendFile} from "node:fs/promises"; await appendFile(new URL(import.meta.url), "// Changed");',
  );
  assert.deepEqual(await f.run("--revision", await f.commit(), "before", "worker"), rejected);
  assert.deepEqual(await readdir(join(f.cwd, "before")), []);
});

/** @param {import("node:test").TestContext} t */
async function mobileFixture(t) {
  const f = await setup(t);
  await f.mobileScript(validators);
  await f.put("packages/validators/src/schema.test.ts", sample);
  await f.put(validatorOutput, sample);
  const captureMobile = async () => f.run("--revision", await f.commit(), "after", "mobile-unit");
  return { ...f, captureMobile };
}

test("R5e mobile captures only validators after archival and rechecks the receipt", async (t) => {
  const f = await mobileFixture(t);
  await f.put(archive, 'throw Error("archive is inert");');
  const id = await f.commit();
  const args = [id, "after", "mobile-unit"];
  const result = await f.run("--revision", ...args);
  assert.equal(result.code, 0, result.stderr);
  const receipt = await readFile(join(f.cwd, "after/mobile-unit.jsonl"), "utf8");
  assert.ok(receipt.includes('"files":["' + validatorOutput + '"]'));
  assert.deepEqual(await f.run("--check-revision", ...args), result);
});

test("R5e mobile rejects the shortened command before archival and a mixed tree", async (t) => {
  const f = await mobileFixture(t);
  await f.put("mobile/app.json", "{}");
  assert.deepEqual(await f.captureMobile(), rejected);
  await f.put(archive, sample);
  assert.deepEqual(await f.captureMobile(), rejected);
  await f.put("mobile/src/core/app.test.ts", sample);
  await f.put("mobile/src/core/dist/core/app.test.js", sample);
  await f.mobileScript(expo);
  assert.deepEqual(await f.captureMobile(), rejected);
});

test("R5e mobile requires archived core tests and the exact validators command", async (t) => {
  const f = await mobileFixture(t);
  assert.deepEqual(await f.captureMobile(), rejected);
  await f.put("legacy/emergent-v1/mobile/src/core/sub/app.test.ts", sample);
  assert.deepEqual(await f.captureMobile(), rejected);
  await f.put(archive, sample);
  await f.mobileScript(expo);
  assert.deepEqual(await f.captureMobile(), rejected);
  await f.mobileScript(validators + " && node scripts/mobile-lint.mjs mobile > /dev/null");
  assert.deepEqual(await f.captureMobile(), rejected);
});

test("R5e mobile refuses stale or missing validator output after archival", async (t) => {
  const f = await mobileFixture(t);
  await f.put(archive, sample);
  const id = await f.commit();
  const args = ["--revision", id, "after", "mobile-unit"];
  await rm(join(f.cwd, validatorOutput));
  assert.deepEqual(await f.run(...args), rejected);
  await f.put(validatorOutput, sample);
  await f.put("packages/validators/dist/extra.test.js", sample);
  assert.deepEqual(await f.run(...args), rejected);
});

/** @param {Awaited<ReturnType<typeof setup>>} f */
async function allLayers(f) {
  await Promise.all([
    f.put("scripts/test/top.test.mjs", sample),
    f.put("scripts/test/sub/ignored.test.mjs", 'throw Error("nested test selected");'),
    f.put("scripts/test/test-names.json", '{"scripts/test/top.test.mjs":["same"]}'),
    f.put("packages/fixtures/src/row.test.ts", sample),
    f.put("packages/fixtures/dist/row.test.js", sample),
    f.put("packages/contracts/scripts/check.test.mjs", sample),
    f.put("packages/validators/src/schema.test.ts", sample),
    f.put(validatorOutput, sample),
    f.put("mobile/src/core/app.test.ts", sample),
    f.put("mobile/src/core/dist/core/app.test.js", sample),
    f.put("apps/api/test/health.test.ts", sample),
    f.put("apps/api/dist/test/health.test.js", sample),
    f.put("db/test/row.test.mjs", sample),
  ]);
}

/** @param {Awaited<ReturnType<typeof setup>>} f @param {string} commit @param {string} dest */
async function captureAll(f, commit, dest) {
  const names = ["harness", "api-unit", "mobile-unit", "worker", "api-integration"];
  return Promise.all(
    names.map(async (name) => {
      const result = await f.run("--revision", commit, dest, name);
      assert.equal(result.code, 0, name + result.stderr);
      return result.stdout;
    }),
  );
}

test("R5e compares the two full revisions and rejects mixed layer evidence", async (t) => {
  const f = await setup(t);
  await allLayers(f);
  const first = await f.commit();
  await captureAll(f, first, "before");
  await f.put("revision.md", "after");
  const next = await f.commit();
  await captureAll(f, next, "after");
  const args = ["--revisions", first, next, "before", "after"];
  const result = await invoke(f.cwd, compare, args);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { before: 8, after: 8, inherited: [], changes: [] });
  const file = "worker.jsonl";
  await f.put("after/" + file, await readFile(join(f.cwd, "before", file), "utf8"));
  assert.deepEqual(await invoke(f.cwd, compare, args), {
    code: 2,
    stdout: "",
    stderr: "Invalid after worker report. Regenerate this layer.\n",
  });
  assert.equal(
    (await invoke(f.cwd, compare, ["--revisions", first, first, "before", "after"])).code,
    2,
  );
});
