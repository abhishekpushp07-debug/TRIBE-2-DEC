import { systemClock } from "@tribe/policy";
// Structured logs with redaction (P002 J, REQ-1110/1111). Every line is one JSON object. Sensitive keys are dropped
// and sensitive patterns in free text are masked before anything is written.
const KEY =
  /authorization|cookie|token|secret|password|passwd|otp|pin|device|^code$|email|phone|mobile|card|upi|vpa|link|url|signature/i;
const PATTERNS: [RegExp, string][] = [
  [/bearer\s+[a-z0-9._~+/=-]+/gi, "Bearer [redacted]"],
  [/https?:\/\/[^\s"'<>]+/gi, "[url]"],
  [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[email]"],
  [/[a-z0-9._-]{2,}@[a-z]{2,}\b/gi, "[upi]"],
  [/\b(?:\d[ -]?){13,19}\b/g, "[card]"],
  [/(?:\+?91[ -]?)?\b[6-9]\d{9}\b/g, "[phone]"],
  [/\+\d{6,15}/g, "[phone]"],
  [/\d{6,}/g, "[number]"],
  [/([?&](?:t|token|code|otp|sig|signature|key)=)[^&\s]+/gi, "$1[redacted]"],
];
// Keep standalone correlation IDs intact. Bearer values and URLs must be masked even if they contain UUIDs.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function redactText(s: string): string {
  if (UUID.test(s)) return s;
  let o = s;
  for (const [re, by] of PATTERNS) o = o.replace(re, by);
  return o;
}
export function redact(v: unknown, depth = 0): unknown {
  if (depth > 5 || typeof v === "bigint" || typeof v === "function") return "[redacted]";
  if (typeof v === "string") return redactText(v);
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => redact(x, depth + 1));
  return Object.fromEntries(
    Object.entries(v).map(([key, value]) => [
      key,
      KEY.test(key) ? "[redacted]" : redact(value, depth + 1),
    ]),
  );
}
export function log(msg: string, fields: Record<string, unknown> = {}): void {
  process.stdout.write(
    JSON.stringify({ t: systemClock.now().toISOString(), msg, ...(redact(fields) as object) }) +
      "\n",
  );
}

const BOOT_ERRORS = [
  "Invalid DATABASE_URL",
  "Invalid TRUST_PROXY_HOPS",
  "Invalid CA_CERT",
  "Invalid EDGE_SUPPLIER",
  "Invalid EDGE_BASE_URL",
  "Invalid EDGE_KEY_ID",
  "Invalid EDGE_SIGNING_KEY",
  "Invalid VIEWER_TICKET_KEYS",
];
export function bootFailure(error: unknown): void {
  const reason =
    error instanceof Error ? BOOT_ERRORS.find((message) => message === error.message) : undefined;
  log("boot_failed", { error: reason ?? "INTERNAL" });
}
