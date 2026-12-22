// One member with a phone: what he watched, and his own order read back as dramas.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Answer, Call } from "./drama-api.ts";
import type { Account, Row, Stage } from "./drama.ts";
import type { FeedApp } from "./feed-app.ts";
import { force } from "./feed-world.ts";

interface List {
  list: string;
  language: string;
  genre: string | null;
  version: number | null;
  because: string | null;
}
interface Order {
  fallback: boolean;
  lists: List[];
  places: number[];
}
interface Episode {
  id: string;
  number: number;
  of: number;
  position_ms: number;
  duration_ms: number;
  play: object | null;
}
interface Lock {
  locked: boolean;
}
interface Item {
  id: string;
  kind: string;
  name: string | null;
  reason: string | null;
  drama: { id: string; title: string };
  episode: Episode & Lock;
}
interface Said {
  code: string;
  items: Item[];
  next: string | null;
  languages: string[];
  genres: string[];
  chosen_at: string | null;
}
interface Shelf {
  kind: string;
  genre: string | null;
  title: { en: string; hi: string };
  dramas: { id: string }[];
}
interface Shared {
  language: string;
  dramas: { id: string; language: string }[];
  shelves: Shelf[];
  chips: { genres: string[]; languages: string[] };
  revision: number;
  picks: { drama_id: string }[];
  issues: { path: string; code: string }[];
  order: {
    free: number;
    released: [number, number][];
    seasons: [number, number][];
    next_at: string | null;
  };
}
/** Every member an answer of these routes may have; a test reads the ones its route returns. */
export type Own = Order & Said & Shared & { hidden: boolean; ticket: string; accepted: number };
export type OwnAnswer = Omit<Answer, "body"> & { body: Own };
const isOwn = (value: unknown): value is Own => typeof value === "object" && value !== null;

export async function ask(app: FeedApp, route: string, call: Call = {}): Promise<OwnAnswer> {
  const answer = await app.call(route, call);
  const body: unknown = JSON.parse(answer.text === "" ? "{}" : answer.text);
  if (!isOwn(body)) throw new Error("not an object");
  return { ...answer, body };
}

export interface Watched {
  number?: number;
  /** Where he left it; "all": he finished it. */
  seconds?: number | "all";
  /** So many minutes ago. */
  minutes?: number;
}

/** The privacy text that a yes has to have seen. */
export const publishPrivacy = (s: Stage): Promise<Row[]> =>
  s.seed(
    "insert into app.rule_editions (scope, edition, locale, body) values ('privacy', 1, 'hi', 'x'), ('privacy', 1, 'en', 'x')",
  );

export class Member {
  readonly account: Account;
  private readonly app: FeedApp;
  constructor(app: FeedApp, account: Account) {
    this.app = app;
    this.account = account;
  }

  /** A new account; with `yes` its history may steer its feed (needs publishPrivacy). */
  static async join(app: FeedApp, yes = false): Promise<Member> {
    const member = new Member(app, await app.s.account());
    if (yes) await member.agree();
    return member;
  }
  /** What he says about suggestions from his history. */
  async agree(given = true): Promise<void> {
    const at = new Date().toISOString();
    await this.done("POST /api/v1/me/consents", {
      purpose: "suggestions",
      given,
      edition: 1,
      locale: "hi",
      at,
    });
  }

  ask(route: string, body?: object): Promise<OwnAnswer> {
    return ask(this.app, route, { as: this.account, ...(body && { body }) });
  }

  /** He was in an episode of each of these dramas. */
  watch(dramas: readonly string[], seen: Watched = {}): Promise<Row[]> {
    const { number = 1, seconds = 60, minutes = 0 } = seen;
    return this.app.s.seed(
      `insert into app.watch_state as w (viewer_id, episode_id, position_ms, finished, seq, seen_at)
       select $1, e.id, $4::int * 1000, $5, extract(epoch from now() - $6::float * interval '1 minute') * 1000, now() - $6::float * interval '1 minute'
       from app.episodes e where e.drama_id = any ($2) and e.number = $3
       on conflict (viewer_id, episode_id) do update set (position_ms, finished, seq, seen_at) =
         (excluded.position_ms, w.finished or excluded.finished, excluded.seq, excluded.seen_at)`,
      [
        this.account.id,
        dramas,
        number,
        seconds === "all" ? 90 : seconds,
        seconds === "all",
        minutes,
      ],
    );
  }
  /** A call that has to succeed: "PUT /api/v1/me/dramas/…/like". */
  async done(route: string, body?: object): Promise<OwnAnswer> {
    const answer = await this.ask(route, body);
    assert.ok([200, 204].includes(answer.status), `${route} ${answer.text}`);
    return answer;
  }
  /** He typed this a moment ago. */
  search(word: string): Promise<OwnAnswer> {
    const searches = [{ word, ago: 0, empty: false }];
    return this.done("POST /api/v1/me/searches", { language: "hi", searches });
  }
  /** His phone plays episode 1 of these dramas to the end and tells it as a phone does. */
  async play(dramas: readonly string[]): Promise<void> {
    const { ticket } = (await this.done("POST /api/v1/viewer/ticket", {})).body;
    const rows = await this.app.s.seed(
      "select id from app.episodes where drama_id = any ($1) and number = 1",
      [dramas],
    );
    const now = Date.now();
    const seen = { watched: 90_000, played: 90_000, from: 0, to: 90_000, start: 300, stall: 0 };
    const beacons = rows.map(({ id: episode }, n) => ({
      ...seen,
      id: randomUUID(),
      episode,
      play: n,
      at: now,
      quality: 540,
      source: "feed",
      first: "feed",
      outcome: "finished",
    }));
    for (let i = 0; i < beacons.length; i += 20) {
      const some = beacons.slice(i, i + 20);
      const body = { sent: now, app: "1.4.0", net: "4g", phone: "mid", beacons: some };
      const told = await ask(this.app, "POST /api/v1/viewer/beacons", { ticket, body });
      assert.equal(told.body.accepted, some.length, told.text);
    }
  }

  /** His own order. A busy machine may answer with the plain list first; this asks until the order itself comes. */
  async mine(language = "hi"): Promise<{ body: Own; ids: string[]; pages: string[] }> {
    for (let turn = 0; ; turn += 1) {
      const { status, body, text } = await this.ask(`GET /api/v1/me/feed?language=${language}`);
      assert.equal(status, 200, text);
      if (!body.fallback) return { body, ...(await resolve(this.app.s, body)) };
      assert.ok(turn < 100, "only the plain list came");
      await new Promise((done) => setTimeout(done, 200));
    }
  }
}

/** What the phone does with an answer: a number is a list and a place in it. */
async function resolve(s: Stage, { lists, places }: Own) {
  const key = (parts: readonly unknown[]) => parts.join(" ");
  const rows = await s.seed(
    "select kind as word, language, genre, version, dramas from app.feed_lists",
  );
  const all = new Map(rows.map((r) => [key([r.word, r.language, r.genre, r.version]), r.dramas]));
  const found = lists.map(({ list, language, genre, version }) => {
    const dramas: unknown = all.get(key([list, language, genre ?? "", version]));
    return Array.isArray(dramas) ? dramas.map(String) : [];
  });
  return {
    ids: places.map((place) => found[Math.floor(place / 1000)]?.[place % 1000] ?? ""),
    pages: places.map((place) => `${Math.floor(place / 1000)}/${Math.floor((place % 1000) / 20)}`),
  };
}

/** Gives each drama the episodes it lacks up to `count`, all out for as long as the drama is. */
export const longer = (s: Stage, dramas: readonly string[], count: number): Promise<Row[]> =>
  force(
    s,
    `with new as (select uuidv7() as id, uuidv7() as video, d.id as drama, d.owner_id, d.published_at as at, number
        from app.dramas d, generate_series(2, $2::int) number where d.id = any ($1)
          and not exists (select from app.episodes e where e.drama_id = d.id and e.number = number.number)),
      e as (insert into app.episodes (id, drama_id, owner_id, number, state, published_at, media_id)
        select id, drama, owner_id, number, 'published', at, video from new)
     insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256,
        duration_ms, package, digest, manifest)
      select video, owner_id, drama, id, 'episode', 1, '{x}', video::text, 'ready', encode(sha256(video::text::bytea), 'hex'), 90000,
        replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"card":"card.jpg"}' from new`,
    [dramas, count],
  );
