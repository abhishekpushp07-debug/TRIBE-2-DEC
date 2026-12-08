// P005 P (REQ-1416): what changed in the OpenAPI contract between two specs, one line per change.
//   node scripts/contract-diff.mjs <old.json | ref:GITREF> <new.json | ref:GITREF>
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SPEC = "packages/contracts/openapi.json";
const load = (a) => JSON.parse(a.startsWith("ref:") ? execFileSync("git", ["show", `${a.slice(4)}:${SPEC}`], { encoding: "utf8" }) : readFileSync(a, "utf8"));
const METHODS = ["get", "put", "post", "patch", "delete"];
const ops = (s) => Object.fromEntries(Object.entries(s.paths || {}).flatMap(([p, o]) => METHODS.filter((m) => o[m]).map((m) => [`${m.toUpperCase()} ${p}`, o[m]])));
const keys = (o) => Object.keys(o || {});
const setDiff = (a, b) => [...b.filter((x) => !a.includes(x)).map((x) => `+${x}`), ...a.filter((x) => !b.includes(x)).map((x) => `-${x}`)];
const [A, B] = process.argv.slice(2).map(load); const oa = ops(A), ob = ops(B); const out = [];
for (const k of keys(ob)) if (!oa[k]) out.push(`+ ${k}`);
for (const k of keys(oa)) if (!ob[k]) out.push(`- ${k}`);
for (const k of keys(oa)) if (ob[k] && JSON.stringify(oa[k]) !== JSON.stringify(ob[k])) {
  const parts = [];
  const r = setDiff(keys(oa[k].responses), keys(ob[k].responses)); if (r.length) parts.push(`responses ${r.join(" ")}`);
  const p = setDiff((oa[k].parameters || []).map((x) => x.name), (ob[k].parameters || []).map((x) => x.name)); if (p.length) parts.push(`parameters ${p.join(" ")}`);
  if (JSON.stringify(oa[k].requestBody) !== JSON.stringify(ob[k].requestBody)) parts.push("request body");
  out.push(`~ ${k}: ${parts.length ? parts.join("; ") : "details"}`);
}
const sa = A.components?.schemas || {}, sb = B.components?.schemas || {};
for (const k of keys(sb)) if (!sa[k]) out.push(`+ schema ${k}`); else if (JSON.stringify(sa[k]) !== JSON.stringify(sb[k])) out.push(`~ schema ${k}`);
for (const k of keys(sa)) if (!sb[k]) out.push(`- schema ${k}`);
console.log(out.length ? out.join("\n") : "(no contract change)");
