// S4 R5 (D-219). Consume scripts/suite-events.mjs JSON lines without retaining error text.
import assert from "node:assert/strict";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

const layers = ["harness", "api-unit", "mobile-unit", "worker", "api-integration"];
type Key = [string, string, "test" | "suite", string[]];
interface Entry {
  key: Key;
  outcome: string;
}
type Results = Map<string, Entry>;

function name(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function fileName(value: unknown): value is string {
  if (!name(value) || /[:\\\p{Cc}]/u.test(value)) return false;
  return value.split("/").every((part) => !["", ".", ".."].includes(part));
}

function outcome(status: unknown, failureType: unknown) {
  if (status === "pass") {
    assert.ok(failureType === undefined || failureType === "");
    return "pass";
  }
  assert.equal(status, "fail");
  assert.ok(name(failureType));
  assert.ok(["testCodeFailure", "subtestsFailed", "hookFailed"].includes(failureType));
  return failureType;
}

function entry(layer: string, line: string): Entry {
  const row: unknown = JSON.parse(line);
  assert.ok(row !== null && typeof row === "object");
  assert.ok("file" in row && fileName(row.file));
  assert.ok("kind" in row);
  assert.ok(row.kind === "test" || row.kind === "suite");
  assert.ok("path" in row && Array.isArray(row.path));
  assert.ok(row.path.length > 0 && row.path.every(name));
  assert.ok("skip" in row);
  assert.equal(row.skip, false);
  assert.ok("todo" in row);
  assert.equal(row.todo, false);
  assert.ok("status" in row);
  return {
    key: [layer, row.file, row.kind, row.path],
    outcome: outcome(row.status, "failureType" in row ? row.failureType : undefined),
  };
}

async function readLayer(directory: string, side: string, layer: string): Promise<Results> {
  try {
    const bytes = await readFile(join(directory, layer + ".jsonl"));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    assert.ok(text.endsWith("\n"));
    const records: Results = new Map();
    for (const line of text.slice(0, -1).split("\n")) {
      const item = entry(layer, line);
      const id = JSON.stringify(item.key);
      assert.ok(!records.has(id));
      records.set(id, item);
    }
    assert.ok([...records.values()].some((item) => item.key[2] === "test"));
    return records;
  } catch (cause) {
    throw new Error(`Invalid ${side} ${layer} report. Regenerate this layer.`, { cause });
  }
}

async function snapshot(directory: string, side: string): Promise<Results> {
  const reports = await Promise.all(layers.map((layer) => readLayer(directory, side, layer)));
  return new Map(reports.flatMap((report) => [...report]));
}

function compare(before: Results, after: Results) {
  const inherited: Key[] = [];
  const changes = [];
  for (const [id, item] of before) {
    const next = after.get(id)?.outcome ?? "absent";
    if (item.outcome !== next) {
      changes.push({ key: item.key, before: item.outcome, after: next });
    } else if (next !== "pass") {
      inherited.push(item.key);
    }
  }
  for (const [id, item] of after) {
    if (!before.has(id)) changes.push({ key: item.key, before: "absent", after: item.outcome });
  }
  console.log(JSON.stringify({ before: before.size, after: after.size, inherited, changes }));
  return Number(changes.some((change) => change.after !== "pass"));
}

async function distinct(left: string, right: string) {
  try {
    const [a, b] = await Promise.all([realpath(left), realpath(right)]);
    assert.notEqual(a, b);
  } catch (cause) {
    throw new Error("Supply separate before and after directories.", { cause });
  }
}

async function main([left, right, extra]: string[]) {
  if (left === undefined || right === undefined || extra !== undefined) {
    console.error("Usage: node scripts/p001/compare-layers.ts BEFORE_DIR AFTER_DIR");
    return 2;
  }
  try {
    await distinct(left, right);
    return compare(await snapshot(left, "before"), await snapshot(right, "after"));
  } catch (failure) {
    if (!(failure instanceof Error)) throw failure;
    console.error(failure.message);
    return 2;
  }
}

process.exitCode = await main(process.argv.slice(2));
