// R11-R15 (P001-A.GP-tools): small summaries and card checks. Usage: node scripts/summaries.mjs map|index|check [card …]|stale|preview
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const usage = () => { console.error("usage: summaries.mjs map | index | check [card …] | stale | preview"); process.exit(2); };
const read = (p) => readFileSync(p, "utf8");
const lines = (text) => text.replace(/\n$/, "").split("\n");
const ct = (path) => +spawnSync("git", ["log", "-1", "--format=%ct", "--", path], { encoding: "utf8" }).stdout.trim() || 0;

function csv(path) { // real CSV: quoted fields may hold commas, quotes ("") and newlines; rows are objects by column name
  const recs = []; let rec = [], f = "", q = false, s = read(path);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ",") { rec.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; rec.push(f); f = ""; recs.push(rec); rec = []; }
    else f += c;
  }
  if (f || rec.length) { rec.push(f); recs.push(rec); }
  const [head, ...body] = recs.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

function map() {
  const crucial = new Map(csv("plan/crucial-units.csv").map((r) => [r.unit, r]));
  const units = []; // { id, wave, crucial, phase }
  for (const l of read("memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md").split("\n")) {
    const c = l.split("|").map((x) => x.trim());
    const phase = /^\[(P\d{3})\]/.exec(c[1] ?? "")?.[1];
    if (!phase) continue;
    const wave = /^(W\d+|Launch)/.exec(c[2])[1], kind = c[3];
    const ids = kind === "feature" ? [/^[A-G]\d\d/.exec(c[4])[0], ...(/ \+ ([A-G]\d\d)\b/.exec(c[4]) ?? []).slice(1)] : phase === "P006" ? ["P006-1", "P006-2"] : [phase];
    for (const id of ids) units.push({ id, phase, wave: crucial.get(id)?.wave ?? wave, crucial: kind === "gate" || kind === "launch" ? kind : crucial.get(id)?.crucial ?? "no" });
  }
  const pockets = new Map(units.map((u) => [u.id, []]));
  for (const p of csv("plan/progress.csv")) {
    const [, phase, part, rest] = /^(P\d{3})-([AB])\.(.*)$/.exec(p.id) ?? [];
    const own = units.filter((u) => u.phase === phase);
    const mine = part === "B" || own.length === 1 ? own : own.filter((u, i) => rest.startsWith(String(i + 1)));
    for (const u of mine) pockets.get(u.id).push(p.status);
  }
  const roll = (s) => s.includes("blocked") ? "blocked" : s.length && s.every((x) => x === "done") ? "done" : s.some((x) => x === "doing" || x === "done") ? "doing" : "todo";
  const card = (u) => { const p = `specs/${u.phase}${/^[A-G]/.test(u.id) ? "-" + u.id : u.id.startsWith("P006-") ? u.id.slice(4) : ""}/CARD.md`; return existsSync(p) ? p : "-"; };
  const rows = units.map((u) => `| ${u.id} | ${u.wave} | ${u.crucial} | ${roll(pockets.get(u.id))} | ${card(u)} |`);
  writeFileSync("plan/MAP.md", ["| unit | wave | crucial | status | card |", "|---|---|---|---|---|", ...rows, ""].join("\n"));
  console.log(`plan/MAP.md: ${rows.length} units`);
}

function index() {
  const out = [], ls = lines(read("plan/02-decision-register.md"));
  ls.forEach((l, i) => {
    const h = /^## (D-\d+)\s*[·:-]?\s*(.*)$/.exec(l);
    if (!h) return;
    let choice = "";
    for (let j = i + 1; j < ls.length && !ls[j].startsWith("## "); j++) {
      const c = /^[-*\s]*\*\*Choice:\*\*\s*(.*)$/.exec(ls[j]);
      if (c) { choice = c[1].trim().slice(0, 120); break; }
    }
    out.push(`- ${h[1]} · ${h[2].trim()} · ${choice}`.trimEnd());
  });
  writeFileSync("plan/decisions-index.md", ["# Decisions index", "", ...out, ""].join("\n"));
  console.log(`plan/decisions-index.md: ${out.length} decisions`);
}

const cards = (name) => readdirSync("specs", { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`specs/${d.name}/${name}`)).map((d) => `specs/${d.name}/${name}`).sort();
const pathsOf = (text) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/:\d+(-\d+)?$/, "")).filter((s) => !/\s/.test(s) && !s.includes("://") && !s.includes("*") && (s.includes("/") || /\.[A-Za-z]{1,5}$/.test(s)));
const testFiles = (dir) => !existsSync(dir) ? [] : readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.split("/").includes("node_modules") && (e.name.includes(".test.") || e.name.startsWith("test_"))).map((e) => `${e.parentPath}/${e.name}`);

function check(args) {
  const files = args.length ? args : [...cards("CARD.md"), ...cards("brief.md")];
  const register = ["plan/02-decision-register.md", "plan/conflicts.md"].map((p) => (existsSync(p) ? read(p) : "")).join("\n");
  const corpus = ["scripts/test", "tests", "apps", "packages", "mobile"].flatMap(testFiles).map(read).join("\n");
  const bad = [];
  for (const f of files) {
    if (!existsSync(f)) { bad.push(`${f}: card not found`); continue; }
    const text = read(f), max = f.endsWith("brief.md") ? 60 : 30;
    if (lines(text).length > max) bad.push(`${f}: ${lines(text).length} lines, more than ${max}`);
    for (const p of pathsOf(text)) if (!existsSync(p)) bad.push(`${f}: path does not exist: ${p}`);
    for (const l of text.split("\n")) for (const t of /\bTests?:(.*)$/.exec(l)?.[1].matchAll(/"([^"]+)"/g) ?? []) if (!corpus.includes(t[1])) bad.push(`${f}: no test named "${t[1]}"`);
    for (const id of new Set(text.match(/\b[DC]-\d{3}\b/g) ?? [])) if (!new RegExp(`\\b${id}\\b`).test(register)) bad.push(`${f}: unknown ${id}`);
  }
  bad.forEach((b) => console.error(b));
  process.exit(bad.length ? 1 : 0);
}

function stale() {
  const bad = [];
  for (const card of cards("CARD.md")) {
    const at = ct(card);
    if (at) for (const p of pathsOf(read(card))) if (existsSync(p) && ct(p) > at) bad.push(`${card}: older than ${p}`);
  }
  bad.forEach((b) => console.error(b));
  process.exit(bad.length ? 1 : 0);
}

function preview() {
  const ls = (...a) => spawnSync("git", a, { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  const day = (p) => spawnSync("git", ["log", "-1", "--format=%cs", "--", p], { encoding: "utf8" }).stdout.trim();
  const shots = ls("ls-files", "previews").filter((p) => /\.(png|jpe?g|gif|webp)$/i.test(p)).map((p) => ({ p, t: ct(p) }))
    .sort((a, b) => b.t - a.t || a.p.localeCompare(b.p)).slice(0, 12)
    .map(({ p }) => `- ${p} (pocket ${p.split("/").length > 2 ? p.split("/")[1] : "-"}, ${day(p)})`);
  const builds = existsSync("previews/builds.csv") ? csv("previews/builds.csv").sort((a, b) => b.date.localeCompare(a.date)) : [];
  const b = builds[0];
  writeFileSync("PREVIEW.md", ["# Preview", "", "## Newest screens", "", ...(shots.length ? shots : ["none yet"]), "", "## Newest demo build", "", b ? `${b.date} · ${b.phase} · ${b.path_or_link}` : "none yet", ""].join("\n"));
  console.log(`PREVIEW.md: ${shots.length} screens`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "check") check(rest);
else if (rest.length || !{ map, index, stale, preview }[cmd]) usage();
else ({ map, index, stale, preview })[cmd]();
