// S4 R5d. Node emits an individual summary per completed file and one overall.
// A process that just exits 0 can look like a pass yet supplies no file summary.
import assert from "node:assert/strict";
import { mkdir, readdir, realpath } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { run, type EventData } from "node:test";
import type { TestEvent } from "node:test/reporters";
import { layers, receipt, seal } from "./compare-layers.ts";
import { inputs, publish, type Inputs } from "./layer-inputs.ts";

function lineage(file: string, id: number | undefined) {
  return JSON.stringify([file, id]);
}

function record(event: EventData.TestPass | EventData.TestFail, path: string[]) {
  const error = "error" in event.details ? event.details.error : undefined;
  const failureType = error && "failureType" in error ? error.failureType : "";
  return JSON.stringify({
    status: error ? "fail" : "pass",
    kind: event.details.type,
    file: relative(process.cwd(), event.file ?? ""),
    path,
    failureType,
    skip: event.skip ?? false,
    todo: event.todo ?? false,
  });
}

function checkCounts(summary: EventData.TestSummary, report: ReturnType<typeof seal>) {
  const { counts } = summary;
  const { tests, suites, failed } = report.totals;
  assert.equal(counts.cancelled + counts.skipped + counts.todo, 0);
  assert.equal(counts.tests, tests);
  assert.equal(counts.suites, suites);
  assert.equal(counts.passed, tests - failed);
  assert.equal(summary.success, failed === 0);
}

function track(event: TestEvent, names: Map<string, string[]>, lines: string[]) {
  if (event.type === "test:start") {
    const { file, name, parentId, testId, nesting } = event.data;
    assert.ok(file !== undefined);
    const parent = names.get(lineage(file, parentId)) ?? [];
    assert.equal(nesting, parent.length);
    const id = lineage(file, testId);
    assert.ok(!names.has(id));
    names.set(id, [...parent, name]);
  }
  if (event.type !== "test:pass" && event.type !== "test:fail") return;
  const { file, testId } = event.data;
  assert.ok(file !== undefined);
  const id = lineage(file, testId);
  const path = names.get(id);
  assert.ok(path);
  lines.push(record(event.data, path));
  names.delete(id);
}

async function collect(layer: string, files: string[], selection?: Inputs) {
  const pending = new Set(files);
  assert.ok(pending.size > 0 && pending.size === files.length);
  const serial = layer === "api-integration" || layer === "worker";
  const options = serial ? { concurrency: 1, timeout: 120_000 } : {};
  const stream: AsyncIterable<TestEvent> = run({ files, ...options });
  const names = new Map<string, string[]>();
  const lines: string[] = [];
  let summary: EventData.TestSummary | undefined;
  for await (const event of stream) {
    if (event.type !== "test:summary") {
      track(event, names, lines);
      continue;
    }
    if (event.data.file === undefined) {
      assert.equal(summary, undefined);
      summary = event.data;
    } else {
      assert.ok(pending.delete(resolve(event.data.file)));
      assert.ok(event.data.counts.tests > 0);
    }
  }
  assert.ok(summary);
  assert.equal(names.size + pending.size, 0);
  const result = seal(layer, lines.join("\n") + "\n", selection);
  checkCounts(summary, result);
  return result;
}

async function capture(dir: string, layer: string, plan: { paths: string[]; selection?: Inputs }) {
  const { paths, selection } = plan;
  await mkdir(dir, { mode: 0o700, recursive: true });
  assert.ok(!(await readdir(dir)).includes(layer + ".jsonl"));
  const files = await Promise.all(paths.map((path) => realpath(path)));
  const result = await collect(layer, files, selection);
  if (selection) assert.deepEqual(await inputs(layer, selection.commit), selection);
  await publish(dir, layer, result.text);
  return result;
}

async function revision(args: string[]) {
  const [mode, commit, dir, layer] = args;
  assert.equal(args.length, 4);
  assert.ok(commit !== undefined && layer !== undefined && dir !== undefined);
  const selection = await inputs(layer, commit);
  if (mode === "--revision") return capture(dir, layer, { paths: selection.files, selection });
  const saved = await receipt(dir, layer, { commit });
  assert.deepEqual(saved.selection, selection);
  return saved;
}

async function runCapture(args: string[]) {
  if (args[0] === "--revision" || args[0] === "--check-revision") return revision(args);
  const verify = args[0] === "--check";
  const [dir, layer, ...paths] = verify ? args.slice(1) : args;
  assert.ok(dir !== undefined && layer !== undefined);
  assert.ok(layers.includes(layer));
  if (verify) assert.equal(paths.length, 0);
  return verify ? receipt(dir, layer, "captured") : capture(dir, layer, { paths });
}

async function main(args: string[]) {
  try {
    const result = await runCapture(args);
    console.log(JSON.stringify(result.totals));
    return Number(result.totals.failed > 0);
  } catch (failure) {
    if (!(failure instanceof Error)) throw failure;
    console.error("Capture rejected. Use complete tests and a fresh destination.");
    return 2;
  }
}

process.exitCode = await main(process.argv.slice(2));
