// S4 R5 (D-219). Consume scripts/suite-events.mjs JSON lines without retaining error text.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { validCommit, type Inputs } from "./layer-inputs.ts";

export const layers: readonly string[] = [
  "harness",
  "api-unit",
  "mobile-unit",
  "worker",
  "api-integration",
];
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

interface Totals {
  layer: string;
  tests: number;
  suites: number;
  failed: number;
}

interface Receipt {
  totals: Totals;
  text: string;
  records: Results;
  selection: Inputs | undefined;
}

export function seal(layer: string, body: string, selection?: Inputs): Receipt {
  assert.ok(layers.includes(layer) && body.endsWith("\n"));
  const records: Results = new Map();
  const totals = { layer, tests: 0, suites: 0, failed: 0 };
  for (const line of body.slice(0, -1).split("\n")) {
    const item = entry(layer, line);
    const id = JSON.stringify(item.key);
    assert.ok(!records.has(id));
    records.set(id, item);
    if (item.key[2] === "suite") {
      totals.suites++;
    } else {
      totals.tests++;
      if (item.outcome !== "pass") totals.failed++;
    }
  }
  assert.ok(totals.tests > 0);
  const format = selection ? "S4/2" : "S4/1";
  const context = selection ? JSON.stringify([layer, selection]) : "";
  const digest = createHash("sha256").update(context).update(body).digest("hex");
  const header = JSON.stringify({ format, ...totals, selection, digest });
  return { totals, text: header + "\n" + body, records, selection };
}

function boundInput(line: string, commit: string): Inputs {
  const header: unknown = JSON.parse(line);
  assert.ok(header !== null && typeof header === "object" && "selection" in header);
  const selected = header.selection;
  assert.ok(selected !== null && typeof selected === "object");
  assert.ok("commit" in selected && selected.commit === commit);
  assert.ok("digest" in selected && typeof selected.digest === "string");
  assert.match(selected.digest, /^[a-f0-9]{64}$/u);
  assert.ok("files" in selected && Array.isArray(selected.files));
  const files = selected.files.filter(fileName);
  assert.ok(files.length > 0 && new Set(files).size === selected.files.length);
  return { commit, files, digest: selected.digest };
}

type Mode = "raw" | "captured" | { commit: string };

export async function receipt(directory: string, layer: string, mode: Mode): Promise<Receipt> {
  assert.ok(layers.includes(layer));
  const bytes = await readFile(join(directory, layer + ".jsonl"));
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (mode === "raw" && !text.startsWith('{"format":')) return seal(layer, text);
  const end = text.indexOf("\n");
  const selection =
    typeof mode === "string" ? undefined : boundInput(text.slice(0, end), mode.commit);
  const result = seal(layer, text.slice(end + 1), selection);
  assert.equal(result.text, text);
  return result;
}

async function snapshot(directory: string, side: string, mode: Mode): Promise<Results> {
  const reports = await Promise.all(
    layers.map(async (layer) => {
      try {
        return (await receipt(directory, layer, mode)).records;
      } catch (cause) {
        throw new Error(`Invalid ${side} ${layer} report. Regenerate this layer.`, { cause });
      }
    }),
  );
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

function usable(value: string | undefined): value is string {
  return value !== undefined && validCommit(value);
}

async function revisions([before, after, left, right, extra]: string[]) {
  if (!usable(before) || !usable(after) || before === after) return 2;
  const supplied = left !== undefined && right !== undefined;
  if (!supplied || extra !== undefined) return 2;
  await distinct(left, right);
  return compare(
    await snapshot(left, "before", { commit: before }),
    await snapshot(right, "after", { commit: after }),
  );
}

async function mainImpl(args: string[]) {
  if (args[0] === "--revisions") return revisions(args.slice(1));
  const captured = args[0] === "--captured";
  const [left, right, extra] = captured ? args.slice(1) : args;
  if (left === undefined || right === undefined || extra !== undefined) {
    console.error("Usage: node scripts/p001/compare-layers.ts [--captured] BEFORE_DIR AFTER_DIR");
    return 2;
  }
  await distinct(left, right);
  const mode = captured ? "captured" : "raw";
  return compare(await snapshot(left, "before", mode), await snapshot(right, "after", mode));
}

async function main(args: string[]) {
  try {
    return await mainImpl(args);
  } catch (failure) {
    if (!(failure instanceof Error)) throw failure;
    console.error(failure.message);
    return 2;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
