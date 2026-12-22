// VD-104, VD-105, VD-306 (plan 07): the one way out for every answer under /api/v1/public/. The edge keeps the answer, one
// in-process copy stands behind it, and only a refill reaches the database. A load never binds an actor.
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import { log } from "../log";
import { sendProblem } from "../problem";

/** Seconds a phone and the edge keep an answer, and how long the edge may serve an old one while it asks or we fail. */
interface Rule {
  readonly phone: number;
  readonly edge: number;
  readonly refill: number;
  readonly error: number;
}
/** One row per public answer. Without a purge a withdrawn page is gone everywhere after phone + edge + refill + 10 s. */
export const RULES = {
  channel: { phone: 30, edge: 60, refill: 30, error: 3600 },
  drama: { phone: 30, edge: 60, refill: 30, error: 3600 },
  episodes: { phone: 30, edge: 60, refill: 30, error: 3600 },
  share: { phone: 30, edge: 60, refill: 30, error: 3600 },
  // The feed's own sum stays inside the minute of a takedown: phone, edge, refill and this process's copy (VD-401.08). With
  // everything behind it away the edge serves the last good one for a day (VD-424.03).
  feed: { phone: 10, edge: 30, refill: 10, error: 86_400 },
  missing: { phone: 5, edge: 10, refill: 5, error: 60 },
} as const satisfies Record<string, Rule>;
export type RuleName = keyof typeof RULES;

export function cacheControl(name: RuleName): string {
  const { phone, edge, refill, error } = RULES[name];
  return `public, max-age=${phone}, s-maxage=${edge}, stale-while-revalidate=${refill}, stale-if-error=${error}`;
}

export const FRESH_MS = 2_000;
const REFILL_MS = 10_000; // an expired copy is served up to this age while its refill runs
const ERROR_MS = 3_600_000; // and up to this age while the database fails
const RETRY_MS = 1_000;

/** Jittered, so copies made together do not expire together. */
export const freshFor = (): number => FRESH_MS * (1 + Math.random() / 2);

/** Reads one answer; null means unknown, withdrawn or private, which nobody can tell apart. */
type Load = () => Promise<object | null>;
interface Copy {
  readonly found: boolean;
  readonly bytes: Buffer;
  readonly etag: string;
}
interface Entry {
  copy: Copy | undefined;
  madeAt: number;
  freshUntil: number;
  refill: Promise<Copy> | undefined;
}

function copyOf(value: object | null): Copy {
  const bytes = Buffer.from(JSON.stringify(value));
  const etag = `"${createHash("sha256").update(bytes).digest("base64url")}"`;
  return { found: value !== null, bytes, etag };
}

/** Finished answers by key: one refill at a time per key, least used key out first. */
export class Snapshots {
  private readonly entries = new Map<string, Entry>();
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  get size(): number {
    return this.entries.size;
  }

  async get(key: string, load: Load): Promise<Copy> {
    const entry = this.entry(key);
    const now = systemClock.now().getTime();
    if (entry.copy && now < entry.freshUntil) return entry.copy;
    const old = now < entry.madeAt + REFILL_MS ? entry.copy : undefined;
    entry.refill ??= this.fill(entry, load);
    return old ?? entry.refill;
  }

  private entry(key: string): Entry {
    const entry = this.entries.get(key) ?? {
      copy: undefined,
      madeAt: 0,
      freshUntil: 0,
      refill: undefined,
    };
    this.entries.delete(key);
    this.entries.set(key, entry);
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= this.limit) break;
      this.entries.delete(oldest);
    }
    return entry;
  }

  /** Rejects only when there is no copy young enough to serve instead. */
  private async fill(entry: Entry, load: Load): Promise<Copy> {
    const start = systemClock.now().getTime();
    try {
      entry.copy = copyOf(await Promise.resolve().then(load));
      entry.madeAt = start;
      entry.freshUntil = start + freshFor();
      return entry.copy;
    } catch (error) {
      if (!entry.copy || start >= entry.madeAt + ERROR_MS) throw error;
      entry.freshUntil = systemClock.now().getTime() + RETRY_MS;
      return entry.copy;
    } finally {
      entry.refill = undefined;
    }
  }
}

const snapshots = new Snapshots(2_000);

/** Whether the caller already has these bytes. An edge may have weakened the tag on its way. */
const holds = (header = "", etag: string): boolean =>
  header.split(",").some((tag) => tag.trim().replace(/^W\//u, "") === etag);

/** The same status, headers and bytes for everyone. `key` names the answer, so it holds every input of `load`. */
export async function publicJson(
  req: Request,
  res: Response,
  ...[key, rule, load]: [key: string, rule: RuleName, load: Load]
): Promise<void> {
  try {
    const copy = await snapshots.get(key, load);
    if (!copy.found) {
      missing(res);
      return;
    }
    res.removeHeader("x-correlation-id"); // it would name the first caller in every cached copy
    res.setHeader("cache-control", cacheControl(rule));
    res.setHeader("etag", copy.etag);
    if (holds(req.headers["if-none-match"], copy.etag)) res.status(304).end();
    else res.status(200).type("json").send(copy.bytes);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "error";
    log("public_read_failed", { correlationId: res.locals.correlationId, error: reason });
    sendProblem(res, "DB_UNAVAILABLE", {}, { "cache-control": "no-store", "retry-after": "5" });
  }
}

/** The one 404 of every public route: a fixed correlation id keeps its bytes the same whatever the reason. */
export function missing(res: Response): void {
  res.removeHeader("x-correlation-id");
  const headers = { "cache-control": cacheControl("missing") };
  sendProblem(res, "NOT_FOUND", { correlationId: "public" }, headers);
}
