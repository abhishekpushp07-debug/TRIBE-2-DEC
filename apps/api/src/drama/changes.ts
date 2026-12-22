// VD-105.03 (plan 07): how one process hears what changed. Every change of a public page writes one event with it (0021); each
// process reads the last minute of them every 3 seconds and drops its copies of what they name, within 5 s of the commit.
import { systemClock } from "@tribe/policy";
import { db } from "../db";
import { log } from "../log";

const EVERY_MS = 3_000;
/** A process that heard nothing for longer cannot know what it missed, so it drops everything. */
const DEAF_MS = 45_000;
const READ = `select op_key, subject_id from app.outbox_events
  where topic = 'page.changed' and created_at > now() - interval '1 minute'`;

interface Store {
  drop(ids: readonly string[]): void;
  clear(): void;
}

export class Changes {
  private readonly store: Store;
  private timer: NodeJS.Timeout | undefined;
  private seen: ReadonlySet<string> = new Set();
  private heardAt = 0;
  private asking = false;

  constructor(store: Store) {
    this.store = store;
  }

  /** Starts with the first public read, and never keeps the process alive. */
  listen(): void {
    if (this.timer) return;
    this.heardAt = systemClock.now().getTime();
    this.timer = setInterval(() => void this.hear(), EVERY_MS).unref();
  }

  private async hear(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    const now = systemClock.now().getTime();
    try {
      const { rows } = await db().query<{ op_key: string; subject_id: string }>(READ);
      if (now - this.heardAt > DEAF_MS) this.store.clear();
      else this.store.drop(rows.filter((e) => !this.seen.has(e.op_key)).map((e) => e.subject_id));
      this.seen = new Set(rows.map((e) => e.op_key));
      this.heardAt = now;
    } catch (error) {
      // The database is away for everyone, or for this process alone. It cannot tell which, so its copies serve on for the
      // hour that a stopped database needs. Where only this line is cut, GET /api/health answers 503 here, and the host
      // stops sending traffic to the process: that is what ends an old page then, not this file.
      log("changes_unheard", { error: error instanceof Error ? error.message : "error" });
    } finally {
      this.asking = false;
    }
  }
}
