// VD-501: many phones share one commit. Calls wait in one buffer until 1,000 rows or 100 ms are together; at most two writes are
// under way; a phone hears 200 only after the commit of its own rows. When the buffer is full, a call has waited too long, or the
// database is away, the phone keeps its records and comes back.
import { randomInt } from "node:crypto";
import { db } from "../../db";
import { databaseAway, Refusal } from "./answer";
import { now } from "./limit";
import type { Batch, Beacon, Cards, Signal } from "./parse";

const FULL = 1_000;
const WAIT = 100;
const WRITES = 2;
/** Rows held by this process, those being written included. */
const BOUND = 8_000;
/** Nobody waits longer than this for a write to begin. */
const PATIENCE = 4_000;
/** The pause between two questions to a database that is away. */
const PAUSE = 1_000;

interface Waiting {
  batch: Batch;
  rows: number;
  since: number;
  done: () => void;
  failed: (error: unknown) => void;
}
type Write = (batch: Batch) => Promise<void>;

/** Whether the database answers at all. */
async function answers(): Promise<boolean> {
  const [asked] = await Promise.allSettled([db().query("select 1")]);
  return asked.status === "fulfilled";
}
const busy = () => new Refusal("PLAYBACK_UNAVAILABLE", randomInt(5, 31)); // spread, so that phones do not come back together
const sizeOf = (batch: Batch) => batch.beacons.length + batch.signals.length + batch.cards.length;
const join = (calls: readonly Waiting[]): Batch => ({
  beacons: calls.flatMap((c) => c.batch.beacons),
  signals: calls.flatMap((c) => c.batch.signals),
  cards: calls.flatMap((c) => c.batch.cards),
});

export class Intake {
  private readonly write: Write;
  private readonly patience: number;
  private readonly isBack: () => Promise<boolean>;
  private readonly queue: Waiting[] = [];
  private waiting = 0;
  private held = 0;
  private writes = 0;
  private timer: NodeJS.Timeout | null = null;
  /** After a write without an answer the database is asked; while it is away nobody is taken in. */
  private base: "here" | "asked" | "away" = "here";

  constructor(write: Write, patience = PATIENCE, isBack = answers) {
    this.write = write;
    this.patience = patience;
    this.isBack = isBack;
  }

  add(batch: Batch): Promise<void> {
    const rows = sizeOf(batch);
    if (this.base === "away" || this.held + rows > BOUND) return Promise.reject(busy());
    return new Promise((done, failed) => {
      this.queue.push({ batch, rows, since: now(), done, failed });
      this.waiting += rows;
      this.held += rows;
      this.next();
    });
  }

  private next(): void {
    if (this.base !== "here") return;
    this.turnAway(now() - this.patience);
    while (this.writes < WRITES && this.queue[0]) {
      const left = this.queue[0].since + WAIT - now();
      if (this.waiting < FULL && left > 0) {
        this.timer ??= setTimeout(() => {
          this.timer = null;
          this.next();
        }, left);
        return;
      }
      this.start(this.cut());
    }
  }
  /** The calls that came before this time; the oldest stand first. */
  private turnAway(before: number): void {
    const young = this.queue.findIndex((call) => call.since >= before);
    for (const call of this.queue.splice(0, young < 0 ? this.queue.length : young)) {
      this.waiting -= call.rows;
      this.held -= call.rows;
      call.failed(busy());
    }
  }
  /** No write begins until the database answers a small question, and nobody waits for one that does not. */
  private async ask(): Promise<void> {
    if (await this.isBack()) {
      this.base = "here";
      this.next();
      return;
    }
    this.base = "away";
    this.turnAway(Infinity);
    setTimeout(() => void this.ask(), PAUSE).unref();
  }
  /** The oldest calls, whole, up to about 1,000 rows. */
  private cut(): Waiting[] {
    let [rows, calls] = [0, 0];
    while (rows < FULL && calls < this.queue.length) rows += this.queue[calls++]?.rows ?? 0;
    this.waiting -= rows;
    return this.queue.splice(0, calls);
  }
  private start(calls: Waiting[]): void {
    this.writes++;
    void this.store(calls).finally(() => {
      this.writes--;
      for (const c of calls) this.held -= c.rows;
      this.next();
    });
  }
  private async store(calls: Waiting[]): Promise<void> {
    try {
      await this.write(join(calls));
      for (const c of calls) c.done();
    } catch (error) {
      await this.refused(calls, error);
    }
  }
  /** A row the database refuses for good must not take the other phones of its batch with it: write the halves apart. */
  private async refused(calls: Waiting[], error: unknown): Promise<void> {
    const away = databaseAway(error);
    if (!away && calls.length > 1) {
      const middle = calls.length >> 1;
      await this.store(calls.slice(0, middle));
      await this.store(calls.slice(middle));
      return;
    }
    for (const c of calls) c.failed(away ? busy() : error);
    if (!away || this.base !== "here") return;
    this.base = "asked";
    void this.ask();
  }
}

type Value = string | number | boolean | null | undefined;
type Column<T> = readonly [type: string, of: (row: T) => Value];
const BEACONS: readonly Column<Beacon>[] = [
  ["uuid", (b) => b.viewer],
  ["uuid", (b) => b.said.episode],
  ["uuid", (b) => b.said.id],
  ["bigint", (b) => b.ms],
  ["bigint", (b) => b.said.play],
  ["integer", (b) => b.said.watched],
  ["integer", (b) => b.said.played],
  ["integer", (b) => b.said.from],
  ["integer", (b) => b.said.to],
  ["integer", (b) => b.said.start],
  ["integer", (b) => b.said.stall],
  ["smallint", (b) => b.said.quality],
  ["smallint", (b) => b.said.cover],
  ["text", (b) => b.said.source],
  ["text", (b) => b.said.first],
  ["text", (b) => b.said.outcome],
  ["text", (b) => b.said.share],
  ["text", (b) => b.call.region],
  ["text", (b) => b.call.app],
  // app.beacons() takes the operator behind the kind of network: "4g:vi".
  ["text", ({ call: { net, carrier } }) => (carrier === null ? net : `${net ?? ""}:${carrier}`)],
  ["text", (b) => b.call.phone],
  ["text", (b) => b.call.supplier],
  ["boolean", (b) => b.counted],
];
const SIGNALS: readonly Column<Signal>[] = [
  ["uuid", (s) => s.viewer],
  ["uuid", (s) => s.said.drama],
  ["uuid", (s) => s.said.episode],
  ["uuid", (s) => s.said.id],
  ["bigint", (s) => s.ms],
  ["text", (s) => s.said.kind],
];
const CARDS: readonly Column<Cards>[] = [
  ["uuid", (c) => c.viewer],
  ["uuid", (c) => c.said.id],
  ["bigint", (c) => c.ms],
  ["text", (c) => c.said.list],
  ["text", (c) => arrayOf(c.said.shown.map((card) => card.drama))],
  ["text", (c) => arrayOf(c.said.shown.map((card) => card.place))],
  ["text", (c) => arrayOf(c.said.shown.map((card) => card.cover))],
];

// The text of an array. The guards let through ids, whole numbers and words without quotes or backslashes, nothing else.
const plain = (value: Value) => String(value ?? "NULL");
const quoted = (value: Value) =>
  value === null || value === undefined ? "NULL" : `"${String(value)}"`;
const arrayOf = (values: readonly Value[]) => `{${values.map(plain).join(",")}}`;
const textOf = <T>(rows: readonly T[], [type, of]: Column<T>) =>
  `{${rows.map((row) => (type === "text" ? quoted : plain)(of(row))).join(",")}}`;

const callOf = <T>(name: string, columns: readonly Column<T>[], from: number) =>
  `app.${name}(${columns.map(([type], i) => `$${from + i}::${type}[]`).join(", ")})`;
// $4 and $6 say when each record happened and what was watched: those that came too late to count are listed.
const ALONE = `select ${callOf("beacons", BEACONS, 1)}, app.list_late($4::bigint[], $6::integer[])`;
const ALL = `${ALONE}, ${callOf("signals", SIGNALS, BEACONS.length + 1)}, ${callOf("cards", CARDS, BEACONS.length + SIGNALS.length + 1)}`;

/** One statement, so one commit for everything these phones said. */
async function store({ beacons, signals, cards }: Batch): Promise<void> {
  const values = BEACONS.map((column) => textOf(beacons, column));
  if (signals.length + cards.length === 0) {
    await db().query(ALONE, values);
    return;
  }
  values.push(
    ...SIGNALS.map((column) => textOf(signals, column)),
    ...CARDS.map((column) => textOf(cards, column)),
  );
  await db().query(ALL, values);
}

export const intake = new Intake(store);
