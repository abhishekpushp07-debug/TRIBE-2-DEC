// D-233: generate a feature's planning files from the same sources as P007-A02.
// A draft has no executable task until the head assigns exact paths (Rule 50).
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";

const usage = "usage: node scripts/unit-new.ts <ledger feature, e.g. P010-A06>";
const inconsistent = "unit-new: inconsistent feature ledgers";

function stop(message: string): never {
  console.error(message);
  process.exit(message === usage ? 2 : 1);
}

// Both plan exports use one record per line. Stop on a malformed row instead of
// shifting fields or splitting a quoted title containing a comma.
function fields(row: string): string[] {
  const csv = row + ",";
  const values = [];
  let end = 0;
  for (const cell of csv.matchAll(/(?:"((?:""|[^"])*)"|([^",]*)),/gy)) {
    values.push(cell[1]?.replaceAll('""', '"') ?? cell[2] ?? "");
    end += cell[0].length;
  }
  if (end !== csv.length) stop(inconsistent);
  return values;
}

async function ledger(name: string) {
  const lines = (await readFile("plan/" + name + ".csv", "utf8")).trimEnd().split(/\r?\n/);
  const header = fields(lines.shift() ?? "");
  return lines.map((line) => {
    const row = fields(line);
    if (row.length !== header.length) stop(inconsistent);
    return Object.fromEntries(header.map((key, i) => [key, row[i]]));
  });
}

function stages(unit: string) {
  const server = Array.from("HIJKLMNOP");
  if (unit === "P007-A02") server.push("OTP", "PIN");
  return [
    { heading: "S1 · Contracts and data", steps: Array.from("ABCDEFG") },
    { heading: "S2 · Rules and effects", steps: [...server, "Q"] },
    { heading: "S3 · Android and failure states", steps: Array.from("RSTUVWX") },
    { heading: "Converge and close", steps: ["Y", "Z"] },
  ];
}

async function draft(unit: string) {
  const phase = unit.slice(0, 4);
  const feature = unit.slice(5);
  const [all, progress, book] = await Promise.all([
    ledger("05-builders-all"),
    ledger("progress"),
    readFile("docs/books/CROSSWALK.md", "utf8"),
  ]);
  const rows = all.filter((row) => row.phase === phase && row.unit === feature);
  if (rows.length === 0) stop(usage);
  const sources = book.split(/\r?\n/).filter((line) => line.startsWith(`| ${phase} | ${feature} `));
  const first = rows.find((r) => r.code === "F-A")?.id ?? "";
  if (sources.length !== 1 || !first.startsWith(phase + "-A.")) stop(inconsistent);
  const work = stages(unit);
  const prefix = first.slice(0, -1);
  const ids = work.flatMap((s) => s.steps);
  const existing = progress.filter(
    (p) => (p.id ?? "").startsWith(phase + "-A.") && (p.title ?? "").startsWith(feature + ": "),
  );
  if (rows.length !== ids.length || existing.length !== ids.length) stop(inconsistent);
  const tasks = work.map((s) => {
    const lines = s.steps.map((step) => {
      const id = prefix + step;
      const row = rows.find((r) => r.id === id);
      const title = existing.find((r) => r.id === id)?.title;
      if (title === undefined || title !== row?.title) stop(inconsistent);
      const assignment = [row.level, row.tag].join(" ");
      if (!/^L[123] (?:head|head-band|hands|overview)$/.test(assignment)) stop(inconsistent);
      return ["- " + id, row.level, row.tag, title.slice(feature.length + 2)].join(" · ");
    });
    return "## " + s.heading + "\n" + lines.join("\n");
  });
  return documents(unit, sources.join(""), tasks.join("\n\n"));
}

function documents(unit: string, source: string, tasks: string) {
  const headings = stages(unit).map((s) => "## " + s.heading);
  const start = headings.slice(0, 3).join("\n\n");
  const goal = "\n\n## Outcome\nDescribe the user action and its success condition.";
  const guide = "memory/product/TRIBE-BUILD-GUIDE/phases/" + unit.slice(0, 4) + ".md";
  const scope = "\n\n## Scope and assumptions\nList exclusions and dependencies.";
  const intro = "# " + unit + " · Draft";
  return {
    "brief.md": [
      intro,
      "## Sources",
      source,
      "Read `docs/books/CROSSWALK.md`, `" + guide + "` and `plan/builder-checklist.md`.",
      "## Scope",
      "Describe the source requirements with page references.",
      "## Dependencies and conflicts",
      "Record the decisions that override the sources.",
    ].join("\n\n"),
    "plan.md": [
      intro,
      "## Before building",
      "Name the skills, exact files, interfaces and crucial paths.",
      ...headings,
      "Record findings, costs and evidence before closing.",
    ].join("\n\n"),
    "spec.md": [
      intro + goal + scope,
      start,
      "## Tests",
      "Name a test under each pocket and map it to a numbered requirement.",
      headings.at(-1),
      "Match every case by name to saved evidence.",
    ].join("\n\n"),
    "tasks.md": [
      intro,
      "Assign each pocket exact files and a builder tag before turning it into a task.",
      tasks,
    ].join("\n\n"),
  };
}

const [unit, ...extra] = process.argv.slice(2);
if (unit === undefined || extra.length > 0 || !/^P\d{3}-[A-G]\d{2}$/.test(unit)) stop(usage);
const drafts = await draft(unit);
if (!(await lstat("specs")).isDirectory()) stop("unit-new: specs must be a directory, not a link");
const folder = "specs/" + unit;
try {
  await mkdir(folder);
} catch (error) {
  if (error instanceof Error && "code" in error && error.code === "EEXIST")
    stop("unit-new: " + folder + " already exists");
  throw error;
}
await Promise.all(
  Object.entries(drafts).map(([file, body]) =>
    writeFile(folder + "/" + file, body + "\n", { flag: "wx" }),
  ),
);
console.log(folder);
