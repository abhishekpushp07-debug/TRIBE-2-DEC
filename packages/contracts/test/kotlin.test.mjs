import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const root = join(import.meta.dirname, "..");
const client = "src/kotlin/HealthClient.kt";
const run = promisify(execFile);

/** @param {string} directory */
function check(directory) {
  return run(process.execPath, [join(root, "scripts/check.mjs")], {
    env: { ...process.env, CONTRACT_DIR: directory },
  });
}

/** @param {import("node:test").TestContext} t */
async function copyContract(t) {
  const dir = await mkdtemp(join(tmpdir(), "kotlin-check-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(join(root, "openapi.json"), join(dir, "openapi.json"));
  await cp(join(root, "src"), join(dir, "src"), { recursive: true });
  return dir;
}

test("P002-A.I the committed Kotlin client is reproducible and public only", async () => {
  const path = join(root, client);
  const text = await readFile(path, "utf8").catch(() => {
    assert.fail("Missing generated Kotlin client");
  });
  assert.match(text, /suspend fun getHealth\(\): HealthResult/u);
  assert.match(text, /get\("\/api\/health"\)/u);
  assert.doesNotMatch(text, /draft-probes|\/auth\/|openapi\.json"/u);
  const result = await check(root);
  assert.equal(result.stdout, "[]\n");
});

for (const { title, file } of [
  { title: "P002-A.I edited and missing Kotlin files are named in the drift report", file: client },
  {
    title: "P002-A.H a missing or edited Kotlin key validator fails the contract check",
    file: "src/kotlin/IdempotencyKey.kt",
  },
]) {
  test(title, async (t) => {
    const dir = await copyContract(t);
    const target = join(dir, file);
    const error = {
      code: 1,
      stdout:
        JSON.stringify([`${file} differs from openapi.json. Run npm run contract:gen`]) + "\n",
    };
    await rm(target, { force: true });
    await assert.rejects(check(dir), error);
    await writeFile(target, "// edited\n");
    await assert.rejects(check(dir), error);
  });
}

test("P002-A.I generated response cases follow the contract and reject unsupported input", async () => {
  const output = await readFile(join(root, client), "utf8").catch(() => {
    assert.fail("Generate the Kotlin readiness client");
  });
  const { generateHealth } = await import("../../../scripts/contracts/kotlin.ts");
  const source = await readFile(join(root, "openapi.json"), "utf8");
  assert.equal(generateHealth(JSON.parse(source)), output);
  const revised = source.replace('"429": {', '"504": {');
  assert.match(generateHealth(JSON.parse(revised)), /503, 504 ->/u);
  const message = "Unsupported getHealth contract. Review the public GET and response schemas.";
  for (const modified of [
    source.replace('"getHealth"', '"renamed"'),
    source.replace('"getHealth",', '"getHealth", "security": [{"session":[]}],'),
    source.replace('"boolean"', '"string"'),
    source.replace('"additionalProperties": false', '"additionalProperties": true'),
    source.replace('"#/components/schemas/Problem"', '"#/components/schemas/Unknown"'),
    source.replace('"openapi":', '"security": [{"session":[]}], "openapi":'),
  ]) {
    assert.throws(() => generateHealth(JSON.parse(modified)), { message });
  }
});

test("P002-A.F changed response metadata fails even if client output has not changed", async (t) => {
  const dir = await copyContract(t);
  const raw = await readFile(join(root, "openapi.json"), "utf8");
  const edited = raw.replace("Readiness after a PostgreSQL round-trip", "Readiness check");
  assert.notEqual(raw, edited, "Expected the readiness summary");
  await writeFile(join(dir, "openapi.json"), edited);
  await assert.rejects(check(dir), {
    code: 1,
    stdout:
      '["openapi.json differs from the code\'s document (schemas or metadata); run npm run contract:gen"]\n',
  });
});
