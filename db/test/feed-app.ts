// The API on a catalogue of its own, with the worker's builder beside it and the line to the database counted.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Answer, Call, Caller } from "./drama-api.ts";
import { openApi } from "./drama-api.ts";
import type { Stage } from "./drama.ts";
import { MINUTE, channels } from "./feed-world.ts";
import { type Wire, wire } from "./wire.ts";

export interface Card {
  id: string;
  title: string;
  language: string;
  genres: string[];
  rating: string;
  channel: { id: string; handle: string };
  episode: { number: number; play: object | null; poster: string | null };
}
/** Every member a feed answer may have; a test reads the ones its route returns. */
export interface Feed {
  version: number;
  total: number;
  next: number | null;
  trial?: { places: number[]; of: number } | null;
  dramas: Card[];
  code: string;
}
export type Page = Omit<Answer, "body"> & { body: Feed };
type Start = (env: Record<string, string>) => Promise<{ url: string; stop: () => Promise<void> }>;
type Build = (desk: { pool: Stage["worker"]; worker: string }, now: Date) => Promise<number>;

const isFeed = (value: unknown): value is Feed => typeof value === "object" && value !== null;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const START = Date.now();
const KEYS = { VIEWER_TICKET_KEYS: randomBytes(32).toString("hex") };

export class FeedApp {
  readonly s: Stage;
  readonly call: Caller;
  readonly line: Wire;
  readonly close: () => Promise<void>;
  private readonly make: Build;
  private readonly many: readonly string[];

  private constructor(
    app: Awaited<ReturnType<typeof openApi>>,
    line: Wire,
    rest: readonly [Build, readonly string[]],
  ) {
    this.s = app.s;
    this.call = app.call;
    this.line = line;
    [this.make, this.many] = rest;
    this.close = async () => {
      await app.close();
      line.close();
    };
  }

  static async open(tag: string, start: Start, make: Build): Promise<FeedApp> {
    const lines: Wire[] = [];
    const app = await openApi(tag, async (env) => {
      const made = await wire(env.DATABASE_URL ?? "", "_lists");
      lines.push(made);
      return start({ ...env, ...KEYS, DATABASE_URL: made.url });
    });
    const [line] = lines;
    assert.ok(line);
    return new FeedApp(app, line, [make, await channels(app.s, 100)]);
  }

  /** One of a hundred channels. */
  channel(i: number): string {
    return this.many[i % this.many.length] ?? "";
  }

  /** Builds the lists as the worker does, this many minutes after the start. */
  build(minute: number): Promise<number> {
    return this.make({ pool: this.s.worker, worker: "w-1" }, new Date(START + minute * MINUTE));
  }

  async page(query: string, more?: Call): Promise<Page> {
    const answer = await this.call(`GET /api/v1/public/feed?${query}`, more);
    const body: unknown = JSON.parse(answer.text);
    if (!isFeed(body)) throw new Error("not a page");
    return { ...answer, body };
  }

  async ids(query: string): Promise<string[]> {
    return (await this.page(query)).body.dramas.map((card) => card.id);
  }

  /** Asks until no page shows one of these. Answers how long that took and what is left. */
  async untilGone(
    pages: readonly string[],
    gone: ReadonlySet<string>,
  ): Promise<{ took: number; shown: string[] }> {
    const start = performance.now();
    for (;;) {
      const shown = (await Promise.all(pages.map((query) => this.ids(query)))).flat();
      const took = performance.now() - start;
      if (!shown.some((id) => gone.has(id))) return { took, shown };
      assert.ok(took < 10_000, "still shown after 10 s");
      await wait(100);
    }
  }
}
