// P001-A.SUITE F1: a node test reporter for scripts/suite.mjs. One JSON line per reported test or suite, built from node's
// own events (not from printed text): the file relative to the working folder, the full path of names (describe chain
// and parent tests included), pass or fail, skip, todo, and the failure's type and message. Node reports each file's
// events in order: test:start before a test's subtests, test:pass or test:fail after them, so a stack per file gives
// the ancestors.
import { relative, resolve } from "node:path";
export default async function* suiteEvents(source) {
  const stacks = new Map();
  for await (const { type, data } of source) {
    if (type !== "test:start" && type !== "test:pass" && type !== "test:fail") continue;
    const file = data.file ? relative(process.cwd(), data.file) : "";
    if (!stacks.has(file)) stacks.set(file, []);
    const stack = stacks.get(file);
    if (type === "test:start") { stack.length = data.nesting; stack.push(data.name); continue; }
    // A failure outside any test (a file that fails to load, a file-level hook) is named after its file.
    const name = file && resolve(data.name) === resolve(file) ? file : data.name;
    const e = data.details?.error, cause = e?.cause;
    const message = type === "test:fail" ? String((cause && typeof cause === "object" ? cause.message : cause) ?? e?.message ?? "") : "";
    yield `${JSON.stringify({ status: type === "test:pass" ? "pass" : "fail", file, path: [...stack.slice(0, data.nesting), name], kind: data.details?.type ?? "file",
      skip: data.skip !== undefined && data.skip !== false, todo: data.todo !== undefined && data.todo !== false, failureType: e?.failureType ?? "", message })}\n`;
  }
}
