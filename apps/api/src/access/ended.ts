// VD-123.03: the phones that were ended in the last minutes. An access token is checked in memory for ten minutes, so each
// process reads this small list every three seconds and an ended phone is out of all of them within five.
import { systemClock } from "@tribe/policy";

const EVERY_MS = 3_000;
// A little longer than an access token lives.
const KEEP_S = 660;
// The promise of five seconds: a list older than this is somebody's business.
const STALE_MS = 5_000;
// Two reads overlap, for a session that was ended in a transaction still open at the first one.
const OVERLAP_S = 10;

interface Ended {
  readonly session_id: string;
  readonly reason: string | null;
}
interface Database {
  query(sql: string, values: number[]): Promise<{ rows: readonly Ended[] }>;
}

export class EndedSessions {
  readonly #ended = new Map<string, { reason: string; until: number }>();
  #readAt = -Infinity;
  #told = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #database: Database;
  readonly #stale: () => void;

  /** `stale` is called once for every time the list could not be read for longer than it may be old. */
  constructor(database: Database, stale: () => void) {
    this.#database = database;
    this.#stale = stale;
  }

  /** Why this session was ended, or undefined for one that may go on. */
  reason(sessionId: string): string | undefined {
    return this.#ended.get(sessionId)?.reason;
  }

  /** Resolves after the first read, so a listener that opens next already knows. */
  async start(): Promise<void> {
    await this.#read(systemClock.now().getTime());
    this.#timer = setTimeout(() => void this.start(), EVERY_MS);
    this.#timer.unref();
  }

  stop(): void {
    clearTimeout(this.#timer);
  }

  /** While the database is away the list stays as it is, and the next read asks for the whole gap. */
  async #read(now: number): Promise<void> {
    const since = (now - this.#readAt) / 1000 + OVERLAP_S;
    const [answer] = await Promise.allSettled([
      this.#database.query("select session_id, reason from app.ended_sessions($1)", [
        Math.min(KEEP_S, Math.ceil(since)),
      ]),
    ]);
    if (answer.status === "fulfilled") {
      this.#readAt = now;
      this.#told = false;
      for (const row of answer.value.rows) {
        const until = now + KEEP_S * 1000;
        this.#ended.set(row.session_id, { reason: row.reason ?? "ended", until });
      }
    }
    if (!this.#told && now - this.#readAt > STALE_MS) {
      this.#told = true;
      this.#stale();
    }
    for (const [id, one] of this.#ended) if (one.until <= now) this.#ended.delete(id);
  }
}
