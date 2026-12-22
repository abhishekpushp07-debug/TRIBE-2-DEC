// VD-104, VD-105, VD-306 (plan 07): the one way out for every answer under /api/v1/public/. The edge keeps the answer, one
// in-process copy stands behind it, and only a refill reaches the database. A load never binds an actor.
import { createHash, randomInt } from "node:crypto";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import { log } from "../log";
import { sendProblem } from "../problem";
import { Changes } from "./changes";

/** Seconds a phone and the edge keep an answer, and how long the edge may serve an old one while it asks or we fail. */
interface Rule {
  readonly phone: number;
  readonly edge: number;
  readonly refill: number;
  readonly error: number;
}
/**
 * One row per public answer. The phone, the edge, its refill and this process together keep no answer for more than 55 s after
 * a change, without any purge (VD-104.05). With our server dead the edge goes on for a day.
 */
const DAY = 86_400;
export const RULES = {
  channel: { phone: 10, edge: 30, refill: 10, error: DAY },
  drama: { phone: 10, edge: 30, refill: 10, error: DAY },
  episodes: { phone: 10, edge: 30, refill: 10, error: DAY },
  share: { phone: 10, edge: 30, refill: 10, error: DAY },
  feed: { phone: 10, edge: 30, refill: 10, error: DAY },
  // One word and its filters, for guest and member alike (VD-413.03).
  search: { phone: 10, edge: 30, refill: 10, error: DAY },
  missing: { phone: 5, edge: 10, refill: 5, error: 60 },
} as const satisfies Record<string, Rule>;
export type RuleName = keyof typeof RULES;

export const FRESH_MS = 2_000;
/** An expired copy is served up to this age while its refill runs. */
export const PROCESS_MS = 5_000;
const ERROR_MS = 3_600_000; // and up to this age while the database is away
const RETRY_MS = 1_000;
const HEARD = 10_000; // changes remembered, far more than fall into one slow read

/** `left`: the seconds until the answer changes by itself. Close to that moment only the edge keeps it, and only until then. */
export function cacheControl(name: RuleName, left = Infinity): string {
  const { phone, edge, refill, error } = RULES[name];
  const ends = left < phone + edge + refill + PROCESS_MS / 1000;
  const until = Math.min(edge, Math.max(1, Math.floor(left)));
  const [own, shared, more] = ends ? [0, until, 0] : [phone, edge, refill];
  return `public, max-age=${own}, s-maxage=${shared}, stale-while-revalidate=${more}, stale-if-error=${error}`;
}

/** Jittered, so copies made together do not expire together. */
export const freshFor = (): number => FRESH_MS * (1 + Math.random() / 2);

interface Limits {
  /** The dramas and channels it shows: a change of one of them drops it. */
  readonly about?: readonly string[];
  /** When it changes by itself. */
  readonly until?: Date | null;
}
/** A public answer with what ends it early. A body that is text already is a page for a browser. */
export class Page<Body extends object | string = object | string> {
  readonly body: Body;
  readonly about: readonly string[];
  readonly until: number;
  constructor(body: Body, { about = [], until = null }: Limits = {}) {
    this.body = body;
    this.about = about;
    this.until = until?.getTime() ?? Infinity;
  }
}
/** The words of app.departures (0021). */
export type Reason = "creator" | "rules" | "legal" | "unavailable";
/** Something that was public once: 410 with its reason, and never what it was (rulings 20 and 43). */
export class Gone extends Page {
  readonly reason: Reason;
  constructor(reason: Reason, about: readonly string[]) {
    super({ reason }, { about });
    this.reason = reason;
  }
}

/** Reads one answer: a page, a plain body, or null for what is unknown or was never public; nobody can tell those apart. */
type Load = () => Promise<object | null>;
/** On show, never there, or gone with its reason. */
type State = "shown" | "unknown" | Reason;
interface Copy {
  readonly state: State;
  readonly type: "html" | "json";
  readonly bytes: Buffer;
  readonly etag: string;
  readonly about: readonly string[];
  readonly until: number;
}
interface Entry {
  copy: Copy | undefined;
  madeAt: number;
  freshUntil: number;
  oldUntil: number;
  refill: Promise<Copy> | undefined;
}

function stateOf(loaded: object | null): State {
  if (loaded === null) return "unknown";
  return loaded instanceof Gone ? loaded.reason : "shown";
}
const isPage = (loaded: object | null): loaded is Page => loaded instanceof Page;
function copyOf(loaded: object | null): Copy {
  const { body, about, until } = isPage(loaded) ? loaded : new Page(loaded ?? {});
  const type = typeof body === "string" ? "html" : "json";
  const bytes = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const etag = `"${createHash("sha256").update(bytes).digest("base64url")}"`;
  return { state: stateOf(loaded), type, bytes, etag, about, until };
}
const clock = () => systemClock.now().getTime();

/** Finished answers by key: one refill at a time per key, bounded by number and by bytes, least used key out first. */
export class Snapshots {
  private readonly entries = new Map<string, Entry>();
  private readonly limit: number;
  private readonly maxBytes: number;
  /** The change that last named an id, by its place in the order in which this process heard them. */
  private readonly heard = new Map<string, number>();
  private changes = 0;
  private cleared = 0;

  constructor(limit: number, maxBytes = 24_000_000) {
    this.limit = limit;
    this.maxBytes = maxBytes;
  }

  get size(): number {
    return this.entries.size;
  }

  async get(key: string, load: Load): Promise<Copy> {
    const entry = this.entry(key);
    const now = clock();
    // A copy from the future: the host's clock was set back, so its times say nothing and it is read again.
    const copy = now >= entry.madeAt ? entry.copy : undefined;
    if (copy && now < entry.freshUntil) return copy;
    const old = now < entry.oldUntil ? copy : undefined;
    entry.refill ??= this.fill(entry, load);
    return old ?? entry.refill;
  }

  /** Forgets every copy that shows one of these, and every read of them that is still on its way. */
  drop(ids: readonly string[]): void {
    this.changes += 1;
    for (const id of ids) {
      this.heard.delete(id);
      this.heard.set(id, this.changes);
    }
    trim(this.heard, HEARD);
    const named = new Set(ids);
    this.forget((copy) => copy.about.some((id) => named.has(id)));
  }

  clear(): void {
    this.changes += 1;
    this.cleared = this.changes;
    this.forget(() => true);
  }

  /** The copy goes out of its place as well: readers who wait for a refill of it get a 503 when that fails, not this copy. */
  private forget(which: (copy: Copy) => boolean): void {
    for (const [key, entry] of this.entries)
      if (entry.copy && which(entry.copy)) {
        entry.copy = undefined;
        this.entries.delete(key);
      }
  }

  private bound(): void {
    const kept = [...this.entries.values()];
    let bytes = kept.reduce((sum, { copy }) => sum + (copy?.bytes.length ?? 0), 0);
    for (const [key, { copy }] of this.entries) {
      if (this.entries.size <= this.limit && bytes <= this.maxBytes) return;
      bytes -= copy?.bytes.length ?? 0;
      this.entries.delete(key);
    }
  }

  private entry(key: string): Entry {
    const known = this.entries.get(key);
    const entry = known ?? {
      copy: undefined,
      madeAt: 0,
      freshUntil: 0,
      oldUntil: 0,
      refill: undefined,
    };
    this.entries.delete(key);
    this.entries.set(key, entry);
    if (!known) this.bound(); // a read that never ends or fails takes a place too
    return entry;
  }

  /** A read that began before a change of what it shows is thrown away and made again. */
  private async read(load: Load): Promise<{ copy: Copy; start: number }> {
    const [began, start] = [this.changes, clock()];
    const copy = copyOf(await Promise.resolve().then(load));
    const late = copy.about.some((id) => (this.heard.get(id) ?? 0) > began);
    return late || this.cleared > began ? this.read(load) : { copy, start };
  }

  /** Rejects only when there is no copy young enough to serve instead. */
  private async fill(entry: Entry, load: Load): Promise<Copy> {
    try {
      const { copy, start } = await this.read(load);
      // Past its moment the change is due: ask again soon.
      const end = copy.until > start ? copy.until : start + RETRY_MS;
      entry.copy = copy;
      entry.madeAt = start;
      entry.freshUntil = Math.min(start + freshFor(), end);
      entry.oldUntil = Math.min(start + PROCESS_MS, end);
      this.bound();
      return copy;
    } catch (error) {
      if (!entry.copy || clock() >= entry.madeAt + ERROR_MS) throw error;
      entry.freshUntil = clock() + RETRY_MS;
      return entry.copy;
    } finally {
      entry.refill = undefined;
    }
  }
}

/** Takes the first entries out until `limit` are left. */
function trim(map: Map<string, unknown>, limit: number): void {
  for (const oldest of map.keys()) {
    if (map.size <= limit) return;
    map.delete(oldest);
  }
}

const snapshots = new Snapshots(2_000);
const changes = new Changes(snapshots);

/** Whether the caller already has these bytes. An edge may have weakened the tag on its way. */
const holds = (header = "", etag: string): boolean =>
  header.split(",").some((tag) => tag.trim().replace(/^W\//u, "") === etag);

/** Why a public address shows nothing: nobody ever saw anything there, it is gone, or we cannot look right now. */
export type Why = Reason | "unknown" | "away";
type Absent = (res: Response, why: Why) => void;

/**
 * The same status, headers and bytes for everyone. `key` names the answer, so it holds every input of `load`. `absent` says that
 * there is nothing: to a program, unless the caller has a page for a person.
 */
export async function publicJson(
  req: Request,
  res: Response,
  ...[key, rule, load, absent = missing]: [key: string, rule: RuleName, load: Load, absent?: Absent]
): Promise<void> {
  changes.listen();
  try {
    const copy = await snapshots.get(key, load);
    if (copy.state !== "shown") {
      absent(res, copy.state);
      return;
    }
    res.removeHeader("x-correlation-id"); // it would name the first caller in every cached copy
    res.setHeader("cache-control", cacheControl(rule, (copy.until - clock()) / 1000));
    res.setHeader("etag", copy.etag);
    if (holds(req.headers["if-none-match"], copy.etag)) res.status(304).end();
    else res.status(200).type(copy.type).send(copy.bytes);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "error";
    log("public_read_failed", { correlationId: res.locals.correlationId, error: reason });
    absent(res, "away");
  }
}

export const absentHeaders = (why: Why): Record<string, string> =>
  why === "away"
    ? { "cache-control": "no-store", "retry-after": String(randomInt(2, 9)) }
    : { "cache-control": cacheControl("missing") };

/** The one 404 of every public route, or the one 410 of each reason. A fixed correlation id keeps the bytes the same. */
export function missing(res: Response, why: Why = "unknown"): void {
  const headers = absentHeaders(why);
  if (why === "away") {
    sendProblem(res, "DB_UNAVAILABLE", {}, headers);
    return;
  }
  res.removeHeader("x-correlation-id");
  if (why === "unknown") sendProblem(res, "NOT_FOUND", { correlationId: "public" }, headers);
  else sendProblem(res, "GONE", { correlationId: "public", reason: why }, headers);
}
