import { systemClock } from "@tribe/policy";
// Structured logs with redaction (P002 J, REQ-1110/1111). Every line is one JSON object. Sensitive keys are dropped
// and sensitive patterns in free text are masked before anything is written.
const KEY = /authorization|cookie|token|secret|password|passwd|otp|^code$|email|phone|mobile|card|upi|vpa|link|url|signature/i;
const PATTERNS: [RegExp, string][] = [
  [/bearer\s+[a-z0-9._~+/=-]+/gi, "Bearer [redacted]"],
  [/https?:\/\/[^\s"'<>]+/gi, "[url]"],
  [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[email]"],
  [/[a-z0-9._-]{2,}@[a-z]{2,}\b/gi, "[upi]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card]"],
  [/(?:\+?91[ -]?)?\b[6-9]\d{9}\b/g, "[phone]"],
  [/\+\d{10,15}/g, "[phone]"],
  [/\d{10,15}/g, "[number]"], // bare phone or card-like digit runs anywhere, e.g. a path segment
  [/([?&](?:t|token|code|otp|sig|signature|key)=)[^&\s]+/gi, "$1[redacted]"],
];
// UUIDs (correlation ids, row ids) carry no personal data; they are set aside first so the digit-run masks cannot
// mangle them and a log line still matches its x-correlation-id header.
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
export function redactText(s: string): string {
  const kept: string[] = [];
  let o = s.replace(UUID, (m) => `\uE000${kept.push(m) - 1}\uE001`);
  for (const [re, by] of PATTERNS) o = o.replace(re, by);
  return o.replace(/\uE000(\d+)\uE001/g, (_, i: string) => kept[Number(i)] ?? "");
}
export function redact(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return redactText(v);
  if (depth > 5 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => redact(x, depth + 1));
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = KEY.test(k) ? "[redacted]" : redact(x, depth + 1);
  return o;
}
export function log(msg: string, fields: Record<string, unknown> = {}): void {
  process.stdout.write(JSON.stringify({ t: systemClock.now().toISOString(), msg, ...(redact(fields) as object) }) + "\n");
}
