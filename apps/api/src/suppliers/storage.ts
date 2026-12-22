// D-186 and D-225. Object references never embed a person, original name or asset ID.
// Uploads live in drama/uploads and @tribe/store since VD-201.
import { randomBytes } from "node:crypto";
import { systemClock, type Clock } from "@tribe/policy";
export { publicCopyRemoval } from "./removal.ts";

export const newObjectKey = (): string => randomBytes(16).toString("hex");

type PrivateGet = (request: { bucket: string; key: string; expiresIn: number }) => Promise<string>;
type Result = { kind: "private-read"; url: string } | { kind: "unavailable" };
interface Alert {
  kind: "private-read-rate";
  count: number;
  windowMs: number;
}
interface Monitoring {
  log: (message: string, fields: Record<string, number>) => void;
  notify?: Notify;
  clock?: Clock;
}
type Notify = (event: Alert) => void | Promise<void>;

const SECOND = 1000;
const PRIVATE_LIMIT = 400;

async function report({ log, notify }: Monitoring, count: number, missed: number): Promise<void> {
  const fields: Record<string, number> = { count, windowMs: SECOND };
  if (missed > 0) fields.missed = missed;
  log("storage_private_read_rate", fields);
  if (!notify) return;
  try {
    await notify({ kind: "private-read-rate", count, windowMs: SECOND });
  } catch {
    log("storage_private_read_alert_failed", fields);
  }
}

// One instance per private bucket. At most 1,000 time slots regardless of traffic.
function mintCounter(monitoring: Monitoring) {
  const clock = monitoring.clock ?? systemClock;
  const slots = new Map<number, number>();
  let count = 0;
  let previous = 0;
  let nextAlert = 0;
  let missed = 0;
  return () => {
    const now = Math.max(previous, clock.now().getTime());
    previous = now;
    for (const [at, n] of slots) {
      if (at > now - SECOND) break;
      count -= n;
      slots.delete(at);
    }
    slots.set(now, (slots.get(now) ?? 0) + 1);
    count++;
    if (count < PRIVATE_LIMIT || now < nextAlert) return;
    nextAlert = now + SECOND;
    const pending = missed;
    missed = 0;
    void report(monitoring, count, pending).catch(() => {
      missed += pending + 1;
    });
  };
}

const OBJECT_KEY = /^[a-f0-9]{32}$/u;

function privateOrigin(bucket: string): string {
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(bucket)) throw new Error("Invalid private bucket");
  return "https://" + bucket + ".blr1.digitaloceanspaces.com/";
}

/** Construct once. Call only after checking the audience, visibility and current asset revision. */
export function privateReads(bucket: string, signGet: PrivateGet, monitoring: Monitoring) {
  const origin = privateOrigin(bucket);
  const minted = mintCounter(monitoring);
  return async (key: string): Promise<Result> => {
    if (!OBJECT_KEY.test(key)) return { kind: "unavailable" };
    let url: string;
    try {
      url = await signGet({ bucket, key, expiresIn: READ_SECONDS });
    } catch {
      return { kind: "unavailable" };
    }
    if (!exactGrant(url, origin + key)) return { kind: "unavailable" };
    minted();
    return { kind: "private-read", url };
  };
}

const READ_SECONDS = 120;

// Verify the raw path before normalization. Never serialize a replacement for the SDK URL.
function exactGrant(url: unknown, target: string): boolean {
  if (typeof url !== "string" || !url.startsWith(target + "?") || url.includes("#")) return false;
  const parsed = URL.parse(url);
  return parsed?.href === url && boundRead(parsed.searchParams);
}

function boundRead(query: URLSearchParams): boolean {
  const single = (name: string) => {
    const values = query.getAll(name);
    return values.length === 1 ? values[0] : undefined;
  };
  if (query.has("uploadId") || query.has("partNumber")) return false;
  return (
    single("X-Amz-Expires") === String(READ_SECONDS) &&
    single("X-Amz-SignedHeaders") === "host" &&
    Boolean(single("X-Amz-Signature"))
  );
}
