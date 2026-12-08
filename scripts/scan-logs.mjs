// P005 T (REQ-1415): scan logs and evidence for personal data or secrets that redaction should have removed.
//   node scripts/scan-logs.mjs [--allowlist <json>] <dir or file …>
// D-147 (V-41): paths holding planted values on purpose are skipped only when listed, with a reason, in the allowlist.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const RULES = { email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/, phone: /(?:\+91[ -]?|\b)[6-9]\d{9}\b/, bearer: /Bearer\s+[A-Za-z0-9._-]{12,}/,
  signed_link: /https?:\/\/[^\s"']+[?&](sig|signature|token|X-Amz-Signature)=/i,
  // Raw provider tokens (GitHub, Slack, OpenAI/Stripe-style, AWS) and key=value secrets, with or without "Bearer".
  provider_token: /\b(gh[pousr]_[A-Za-z0-9]{30,}|xox[abposr]-[A-Za-z0-9-]{10,}|sk[-_](live_|test_)?[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/,
  key_value_secret: /\b(api[_-]?(token|key)|access[_-]?token|auth[_-]?token|client[_-]?secret|password)\s*[=:]\s*["']?[A-Za-z0-9_\-+/]{12,}/i };
const luhn = (d) => { let sum = 0; for (let i = 0; i < d.length; i++) { let x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; } return sum % 10 === 0; };
// A card number: 13–19 digits (spaces or dashes allowed, not decimals) that pass the Luhn check.
// A plain 13-digit number starting with 1 is an epoch-millisecond timestamp (2001–2033); no card network issues those.
const card = (t) => [...t.matchAll(/(?<![\d.])(?:\d[ -]?){12,18}\d(?![\d.])/g)].some((m) => !/^1\d{12}$/.test(m[0]) && luhn(m[0].replace(/\D/g, "")));
let args = process.argv.slice(2); let skip = [];
if (args[0] === "--allowlist") { skip = JSON.parse(readFileSync(args[1], "utf8")).skip; args = args.slice(2); }
const skipped = (p) => { const a = resolve(p); return skip.find((x) => { const b = resolve(x.path); return a === b || a.startsWith(b + "/"); }); };
const files = (p) => skipped(p) ? [] : statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : /\.(log|txt|json|jsonl|md)$/.test(p) ? [p] : [];
const hits = [];
for (const f of args.flatMap(files)) readFileSync(f, "utf8").split("\n").forEach((l, i) => { const t = (f.endsWith(".md") ? l.replace(/`[0-9]+`/g, "") : l).replace(UUID, "");  // markdown: `123…` is a quoted value
  for (const [k, re] of Object.entries(RULES)) if (re.test(t)) hits.push(`${f}:${i + 1}: ${k}`);
  if (card(t)) hits.push(`${f}:${i + 1}: card`); });
console.log(JSON.stringify({ logs_clean: hits.length === 0, hits: hits.slice(0, 50), total: hits.length, skipped: skip.map((x) => `${x.path}: ${x.reason}`) })); process.exit(hits.length ? 1 : 0);
