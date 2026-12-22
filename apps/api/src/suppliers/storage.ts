// D-186 and D-225. Object references never embed a person, original name or asset ID.
import { randomBytes } from "node:crypto";
import { systemClock, type Clock } from "@tribe/policy";

export function newObjectKey(): string {
  return randomBytes(16).toString("hex");
}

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

// Compare the raw path before normalization. A grant must survive a URL round trip.
function exactGrant(url: unknown, origin: string, key: string): url is string {
  if (typeof url !== "string" || url.includes("#")) return false;
  const prefix = origin + key + "?";
  return url.startsWith(prefix) && url.length > prefix.length && URL.parse(url)?.href === url;
}

/** Construct once. Call only after checking the audience, visibility and current asset revision. */
export function privateReads(bucket: string, signGet: PrivateGet, monitoring: Monitoring) {
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u.test(bucket)) throw new Error("Invalid private bucket");
  const origin = "https://" + bucket + ".blr1.digitaloceanspaces.com/";
  const minted = mintCounter(monitoring);
  return async (key: string): Promise<Result> => {
    if (!/^[a-f0-9]{32}$/u.test(key)) return { kind: "unavailable" };
    let url: string;
    try {
      url = await signGet({ bucket, key, expiresIn: 120 });
    } catch {
      return { kind: "unavailable" };
    }
    if (!exactGrant(url, origin, key)) return { kind: "unavailable" };
    minted();
    return { kind: "private-read", url };
  };
}
