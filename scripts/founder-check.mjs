// P005 R (REQ-1418): the founder-check script for a feature, generated from its Product page in the digest:
// six steps, two phones, one pass box per step.   node scripts/founder-check.mjs A01
import { readFileSync, existsSync } from "node:fs";
const id = process.argv[2] || ""; const f = new URL(`../memory/product/try/digest/features/${id}.md`, import.meta.url).pathname;
if (!/^[A-Z]\d{2}$/.test(id) || !existsSync(f)) { console.error(`founder-check: no Product page for "${id}"`); process.exit(1); }
const page = readFileSync(f, "utf8"); const h = /^## PRODUCT (p\d+) FOUNDER CHECK\n```\n([\s\S]*?)```/m.exec(page);
if (!h) { console.error(`founder-check: ${id} has no FOUNDER CHECK section`); process.exit(1); }
// The page is a two-column table flattened to text: each printed line is "<do this part> <you should see part>".
// First line of a step: the second column starts at a capitalised word; pick the one whose left part is closest to the
// usual column width (34 characters), with a bonus right after a sentence end. Wrapped lines: split after the first
// sentence end, else at the step's column width; a lone fragment goes to the second column when the first is complete.
const lines = h[2].split("\n"); const end = lines.findIndex((l) => /^IF ANY STEP FAILS/.test(l)); const steps = [];
const words = (t) => t.split(" ").filter(Boolean);
function greedy(t, width) { const w = words(t); let left = ""; let i = 0; for (; i < w.length; i++) { const next = left ? `${left} ${w[i]}` : w[i]; if (next.length > width) break; left = next; } return [left, w.slice(i).join(" ")]; }
function splitFirst(t) {
  const w = words(t); let best = null;
  for (let i = 1; i < w.length; i++) {
    if (!/^[A-Z]/.test(w[i])) continue; const left = w.slice(0, i).join(" "); if (left.length < 15) continue;
    const score = Math.abs(left.length - 34) - (/[.!?]$/.test(w[i - 1]) ? 10 : 0);
    if (!best || score < best.score) best = { score, i };
  }
  return best ? [w.slice(0, best.i).join(" "), w.slice(best.i).join(" ")] : greedy(t, 36);
}
function splitWrapped(t, width, st) {
  const w = words(t); const at = (i) => [w.slice(0, i + 1).join(" "), w.slice(i + 1).join(" ")];
  for (const re of [/[.!?]$/, /[,;:]$/]) for (let i = 0; i < w.length - 1; i++) { if (w.slice(0, i + 1).join(" ").length > width + 3) break; if (re.test(w[i])) return at(i); }
  const [d, e] = greedy(t, width);
  if (!e && st.see.length && /[.!?]$/.test(st.do[st.do.length - 1] ?? "")) return ["", d];  // the first column already ended
  return [d, e];
}
for (const raw of lines.slice(0, end < 0 ? undefined : end)) {
  const l = raw.replace(/\s*\[ \]\s*$/, "").trim(); const m = /^(\d) (.*)$/.exec(l);
  if (m && Number(m[1]) === steps.length + 1) { const [d, e] = splitFirst(m[2]); steps.push({ do: [d], see: e ? [e] : [], width: d.length }); }
  else if (steps.length && l && !/^STEP DO THIS/.test(l)) { const st = steps[steps.length - 1]; const [d, e] = splitWrapped(l, st.width, st); if (d) st.do.push(d); if (e) st.see.push(e); }
}
const cell = (parts) => parts.join(" ").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const clean = steps.map((s) => ({ do: cell(s.do), see: cell(s.see) }));
if (clean.length !== 6) { console.error(`founder-check: ${id} has ${clean.length} steps, expected 6`); process.exit(1); }
console.log([`# ${id} founder check`, "", `Source: Product page ${h[1]} (digest/features/${id}.md). Two phones: **Phone A** and **Phone B**, each signed in with a synthetic account from the standard fixtures.`, "",
  `The two columns are rebuilt from the book's flattened text; if a cell reads oddly, check Product page ${h[1]}.`, "",
  "| # | Do this | You should see | Pass? |", "|---|---|---|---|", ...clean.map((s, i) => `| ${i + 1} | ${s.do} | ${s.see} | [ ] pass |`), "",
  "If any step fails: do not accept. Send the step number and a screenshot, and ask for a failing test first."].join("\n"));
