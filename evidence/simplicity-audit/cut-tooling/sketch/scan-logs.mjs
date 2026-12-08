// SKETCH (untested, for measuring the simplify proposal): the one scanner for secrets and personal data, replacing
// scripts/scan-logs.mjs and scripts/secret-scan.sh. Prints file:line: rule, never a value. Exit 1 on any hit.
//   node scripts/scan-logs.mjs [--allowlist <json>] <file or dir> ... | -        logs and evidence: secrets and personal data
//   node scripts/scan-logs.mjs --secrets-only [<path> ... | -]                   the tree (default: every tracked or new file),
//   git log --all -p -U0 | node scripts/scan-logs.mjs --secrets-only -          or the git history (ship-safety-check)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const RULES = {
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/, phone: /(?:\+91[ -]?|\b)[6-9]\d{9}\b/, bearer: /Bearer\s+[A-Za-z0-9._-]{12,}/,
  signed_link: /https?:\/\/[^\s"']+[?&](sig|signature|token|X-Amz-Signature)=/i,
  provider_token: /\b(gh[pousr]_[A-Za-z0-9]{30,}|xox[abposr]-[A-Za-z0-9-]{10,}|sk[-_](live_|test_|ant-|proj-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|rzp_(live|test)_[A-Za-z0-9]{10,})\b/,
  key_value_secret: /\b(api[_-]?(token|key)|access[_-]?token|auth[_-]?token|client[_-]?secret|password)\s*[=:]\s*["']?[A-Za-z0-9_\-+/]{12,}/i,
  private_key: /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/, jwt: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./,
  url_password: /(postgres(ql)?|mongodb(\+srv)?|mysql|redis):\/\/[^:/\s]+:[^@/\s]{6,}@/,
};
const PERSONAL = ["email", "phone"];
// The values of this environment's secrets, matched literally (a secret with no known shape is still caught).
const LITERALS = Object.entries(process.env).filter(([k, v]) => /KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL/.test(k) && v.length >= 12).map(([, v]) => v);
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const luhn = (d) => [...d].reverse().reduce((s, c, i) => s + (i % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][c] : Number(c)), 0) % 10 === 0;
// 13 to 19 digits that pass the Luhn check; a 13-digit number starting with 1 is an epoch-millisecond time, not a card.
const card = (t) => [...t.matchAll(/(?<![\d.])(?:\d[ -]?){12,18}\d(?![\d.])/g)].some((m) => !/^1\d{12}$/.test(m[0]) && luhn(m[0].replace(/\D/g, "")));

let args = process.argv.slice(2);
const secretsOnly = args[0] === "--secrets-only"; // examples of emails and phone numbers are normal in code and docs
args = secretsOnly ? args.slice(1) : args;
const skip = args[0] === "--allowlist" ? JSON.parse(readFileSync(args[1], "utf8")).skip : [];
args = args[0] === "--allowlist" ? args.slice(2) : args;
const skipped = (p) => skip.some((x) => resolve(p) === resolve(x.path) || resolve(p).startsWith(resolve(x.path) + "/"));
const files = (p) => (skipped(p) ? [] : statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : [p]);
const inputs = args.length ? args : execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" }).split("\n").filter(Boolean);
const hits = [];
for (const f of inputs.flatMap((p) => (p === "-" ? [p] : files(p)))) {
  const text = readFileSync(f === "-" ? 0 : f, "utf8");
  if (text.includes("\0")) continue; // a binary file
  text.split("\n").forEach((line, i) => {
    const t = (f.endsWith(".md") ? line.replace(/`[0-9]+`/g, "") : line).replace(UUID, ""); // markdown: `123…` is a quoted value
    for (const [rule, re] of Object.entries(RULES)) if (re.test(t) && !(secretsOnly && PERSONAL.includes(rule))) hits.push(`${f}:${i + 1}: ${rule}`);
    if (!secretsOnly && card(t)) hits.push(`${f}:${i + 1}: card`);
    if (LITERALS.some((v) => line.includes(v))) hits.push(`${f}:${i + 1}: an environment secret's value`);
  });
}
console.log(JSON.stringify({ clean: hits.length === 0, total: hits.length, hits: hits.slice(0, 50), skipped: skip.map((x) => `${x.path}: ${x.reason}`) }));
process.exit(hits.length ? 1 : 0);
