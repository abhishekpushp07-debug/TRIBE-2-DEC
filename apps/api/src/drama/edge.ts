// VD-104, VD-105, VD-306 (plan 07): the one way out for every answer under /api/v1/public/. The edge keeps the answer, one
// in-process copy stands behind it, and only a refill reaches the database. A load never binds an actor.
import { createHash, randomInt } from "node:crypto";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import type { Store } from "@tribe/store";
import { log } from "../log";
import { sendProblem } from "../problem";
import { Changes } from "./changes";
import { listen, without } from "./stops";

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
  playlists: { phone: 10, edge: 30, refill: 10, error: DAY },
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

/** The part of its row's time that a copy lives at the edge, a third to all of it: copies made together end apart (VD-310.01). */
const drawn = (): number => 1 - (Math.random() * 2) / 3;

/** `left`: the seconds until the answer changes by itself. Close to that moment only the edge keeps it, and only until then. */
export function cacheControl(name: RuleName, left = Infinity, part = drawn()): string {
  const { phone, edge, refill, error } = RULES[name];
  const shared = Math.min(Math.ceil(edge * part), Math.max(0, Math.floor(left)));
  const ends = left < phone + edge + refill + PROCESS_MS / 1000;
  const [own, more] = ends ? [0, 0] : [phone, refill];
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
/** A public answer with what ends it early. */
export class Page {
  readonly body: object;
  readonly about: readonly string[];
  readonly until: number;
  constructor(body: object, { about = [], until = null }: Limits = {}) {
    this.body = body;
    this.about = about;
    this.until = until?.getTime() ?? Infinity;
  }
}
/** The words of app.departures (0021). */
export type Reason = "creator" | "rules" | "legal" | "unavailable";
/** What is not on show. Once public: 410 with its reason, and never what it was (rulings 20 and 43). All else is "unknown". */
export class Gone extends Page {
  readonly reason: Reason | "unknown";
  constructor(reason: Reason | "unknown", about: readonly string[], until: Date | null = null) {
    super({ reason }, { about, until });
    this.reason = reason;
  }
}

/** Reads one answer: a page, a plain body, or null for what is unknown or was never public; nobody can tell those apart. */
type Load = () => Promise<object | null>;
/** On show, never there, or gone with its reason. */
type State = "shown" | "unknown" | Reason;
interface Copy {
  readonly state: State;
  readonly bytes: Buffer;
  readonly etag: string;
  readonly about: readonly string[];
  readonly until: number;
  readonly madeAt: number;
  readonly part: number;
}
interface Entry {
  copy: Copy | undefined;
  freshUntil: number;
  oldUntil: number;
  refill: Promise<Copy> | undefined;
}

function stateOf(loaded: object | null): State {
  if (loaded === null) return "unknown";
  return loaded instanceof Gone ? loaded.reason : "shown";
}
const written = (text: string) => {
  const bytes = Buffer.from(text);
  return { bytes, etag: `"${createHash("sha256").update(bytes).digest("base64url")}"` };
};
function copyOf(loaded: object | null, madeAt: number): Copy {
  const { body, about, until } = loaded instanceof Page ? loaded : new Page(loaded ?? {});
  const text = written(JSON.stringify(body));
  return { state: stateOf(loaded), ...text, about, until, madeAt, part: drawn() };
}
const clock = () => systemClock.now().getTime();
/**
 * The seconds a copy may still live. One that was read after its moment waits for a release that is due: a page lives a second, a
 * refusal not at all, so that it never stands before the first good answer (VD-309.09).
 */
function leftOf({ state, until, madeAt }: Copy, now: number): number {
  if (until > madeAt) return (until - now) / 1000;
  return state === "shown" ? 1 : 0;
}

/** Finished answers by key: one refill at a time per key, bounded by number and by bytes, least used key out first. */
export class Snapshots {
  private readonly entries = new Map<string, Entry>();
  private readonly limit: number;
  private readonly maxBytes: number;
  /** The change that last named an id, by its place in the order in which this process heard them. */
  private readonly heard = new Map<string, number>();
  private changes = 0;
  private cleared = 0;
  private stopped: ReadonlySet<string> = new Set();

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
    const copy = entry.copy && now >= entry.copy.madeAt ? entry.copy : undefined;
    if (copy && now < entry.freshUntil) return copy;
    const old = now < entry.oldUntil ? copy : undefined;
    entry.refill ??= this.fill(key, entry, load);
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

  /** From now on no copy shows one of these dramas, the old ones too: they are changed without the database (VD-424.05). */
  stop(dramas: ReadonlySet<string>): void {
    this.stopped = dramas;
    for (const [key, entry] of this.entries) entry.copy &&= this.kept(key, entry.copy);
  }
  private kept(key: string, copy: Copy): Copy {
    const named = [...this.stopped].filter((id) => key.includes(id) || copy.bytes.includes(id));
    if (named.length === 0 || copy.state !== "shown") return copy;
    const own = named.some((id) => key.includes(id));
    const left = own ? "null" : without(copy.bytes.toString(), this.stopped);
    if (left === "null") return copyOf(new Gone("unavailable", copy.about), copy.madeAt);
    return { ...copy, ...written(left) };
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
  private async read(load: Load): Promise<Copy> {
    const [began, start] = [this.changes, clock()];
    const copy = copyOf(await Promise.resolve().then(load), start);
    const late = copy.about.some((id) => (this.heard.get(id) ?? 0) > began);
    return late || this.cleared > began ? this.read(load) : copy;
  }

  /** Rejects only when there is no copy young enough to serve instead. */
  private async fill(key: string, entry: Entry, load: Load): Promise<Copy> {
    try {
      const copy = this.kept(key, await this.read(load));
      const start = copy.madeAt;
      const end = start + leftOf(copy, start) * 1000;
      entry.copy = copy;
      entry.freshUntil = Math.min(start + freshFor(), end);
      entry.oldUntil = Math.min(start + PROCESS_MS, end);
      this.bound();
      return copy;
    } catch (error) {
      if (!entry.copy || clock() >= entry.copy.madeAt + ERROR_MS) throw error;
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
/** From the start of the process on. */
export function hearStops(store: Store): void {
  listen(store, (dramas) => {
    snapshots.stop(dramas);
  });
}

/** Whether the caller already has these bytes. An edge may have weakened the tag on its way. */
const holds = (header = "", etag: string): boolean =>
  header.split(",").some((tag) => tag.trim().replace(/^W\//u, "") === etag);

/** The same status, headers and bytes for everyone. `key` names the answer, so it holds every input of `load`. */
export async function publicJson(
  req: Request,
  res: Response,
  ...[key, rule, load]: [key: string, rule: RuleName, load: Load]
): Promise<void> {
  changes.listen();
  try {
    const copy = await snapshots.get(key, load);
    const left = leftOf(copy, clock());
    if (copy.state !== "shown") {
      missing(res, copy.state, left);
      return;
    }
    res.removeHeader("x-correlation-id"); // it would name the first caller in every cached copy
    res.setHeader("cache-control", cacheControl(rule, left, copy.part));
    res.setHeader("etag", copy.etag);
    if (holds(req.headers["if-none-match"], copy.etag)) res.status(304).end();
    else res.status(200).type("json").send(copy.bytes);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "error";
    log("public_read_failed", { correlationId: res.locals.correlationId, error: reason });
    const later = { "cache-control": "no-store", "retry-after": String(randomInt(2, 9)) };
    sendProblem(res, "DB_UNAVAILABLE", {}, later);
  }
}

/**
 * The one 404 of every public route, or the one 410 of each reason. A fixed correlation id keeps the bytes the same, and its life is
 * not drawn: nothing tells two of them apart (VD-104.06).
 */
export function missing(res: Response, why: Gone["reason"] = "unknown", left = Infinity): void {
  res.removeHeader("x-correlation-id");
  const headers = { "cache-control": cacheControl("missing", left, 1) };
  if (why === "unknown") sendProblem(res, "NOT_FOUND", { correlationId: "public" }, headers);
  else sendProblem(res, "GONE", { correlationId: "public", reason: why }, headers);
}
