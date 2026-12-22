// REQ-1102. Readiness asks the database on its own connection from a timer, so a busy pool never reads as a dead one.
const EVERY_MS = 3_000;
const FAILURES = 3;

interface Database {
  query(sql: string): Promise<{ rows: readonly { one?: unknown }[] }>;
}

async function answers(database: Database): Promise<boolean> {
  try {
    const { rows } = await database.query("select 1 as one");
    return rows.length === 1 && rows[0]?.one === 1;
  } catch {
    // Refused, timed out or shutting down: for readiness these are one answer.
    return false;
  }
}

export class Readiness {
  #ready = false;
  #failures = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  /** The last result. Not ready until the first good answer; then only three failures in a row say down. */
  get ready(): boolean {
    return this.#ready;
  }

  /** Resolves after the first check, so a listener that opens next already knows. */
  async start(): Promise<void> {
    const good = await answers(this.#database);
    this.#failures = good ? 0 : this.#failures + 1;
    this.#ready = good || (this.#ready && this.#failures < FAILURES);
    this.#timer = setTimeout(() => void this.start(), EVERY_MS);
    this.#timer.unref();
  }

  stop(): void {
    clearTimeout(this.#timer);
  }
}
