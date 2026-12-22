// People who typed words, for the tests of suggestions and trending words: members with a history of their own through the
// API, and crowds whose marks are planted as app.keep_searches makes them.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { Account, Row, Stage } from "./drama.ts";
import type { SearchApp } from "./search-app.ts";

interface Typed {
  text: string;
  /** This many different people. */
  people: number;
  /** The number of the first of them: words with the same numbers were typed by the same people. */
  from?: number;
  language?: string;
  /** This many days ago. */
  days?: number;
  /** Nothing was found for it. */
  empty?: boolean;
}
export async function typed(s: Stage, words: readonly Typed[]): Promise<void> {
  const rows = words.map((one) => ({ from: 0, language: "hi", days: 0, empty: false, ...one }));
  await s.seed(
    `insert into app.search_marks (slot, day, language, word, person, typed, empty)
     select app.mark_slot(x.day), x.day, x.language, x.word, sha256(convert_to('person ' || (x."from" + n), 'UTF8')), x.text, x.empty
     from (select *, (now() at time zone 'Asia/Kolkata')::date - days as day, app.search_key(text) as word
       from json_to_recordset($1) as t (text text, people int, "from" int, language text, days int, empty boolean)) x,
       generate_series(1, x.people) n
     where x.word <> '' on conflict do nothing`,
    [JSON.stringify(rows)],
  );
}

/** Words with so many people today as the worker has counted them, for more people than are worth planting one by one. */
export async function counted(s: Stage, words: readonly string[], people: number): Promise<void> {
  await s.seed(
    `insert into app.search_counts (day, language, word, typed, people, empty)
     select distinct on (word) (now() at time zone 'Asia/Kolkata')::date, 'hi', word, text, $2::int, 0
     from (select text, app.search_key(text) as word from unnest($1::text[]) text) x where word <> '' order by word, text
     on conflict (day, language, word) do update set people = excluded.people`,
    [words, people],
  );
}

/** A member who joined `days` ago. */
export async function member(s: Stage, days = 30): Promise<Account> {
  const made = await s.account();
  const at =
    "update app.accounts set created_at = now() - $2::int * interval '1 day' where id = $1";
  await s.seed(at, [made.id, days]);
  return made;
}
/** Another phone of the same account: a sign-in of its own. */
export async function secondPhone(s: Stage, { id }: Account): Promise<Account> {
  const token = randomBytes(32).toString("base64url");
  await s.seed(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
       values ($1, 1, $2, $2, now() + interval '1 hour')`,
    [id, createHash("sha256").update(token).digest()],
  );
  return { id, token };
}

export interface Search {
  word: string;
  /** Typed this many seconds ago. */
  ago?: number;
  empty?: boolean;
}
type Nullable<T> = T | null;
export interface Mine {
  paused: boolean;
  months: Nullable<number>;
  searches: { word: string; at: string }[];
}
const isMine = (value: unknown): value is Mine =>
  typeof value === "object" && value !== null && "searches" in value;

/** A member's own searches as the phone sends, reads and clears them. */
export class Own {
  private readonly app: SearchApp;
  private readonly as: Account;
  constructor(app: SearchApp, as: Account) {
    this.app = app;
    this.as = as;
  }
  /** Sends them, fifty at a time. */
  async send(searches: readonly Search[], language = "hi"): Promise<void> {
    for (let from = 0; from < searches.length; from += 50) {
      const some = searches.slice(from, from + 50);
      const all = some.map((one) => ({ ago: 0, empty: false, ...one }));
      await this.post("", { language, searches: all });
    }
  }
  clear = (what: object): Promise<void> => this.post("/clear", what);
  async post(path: string, body: object): Promise<void> {
    const { status, text } = await this.app.call(`POST /api/v1/me/searches${path}`, {
      as: this.as,
      body,
    });
    assert.equal(status, 200, text);
  }
  async set(body: object): Promise<void> {
    const { status, text } = await this.app.call("PUT /api/v1/me/searches/settings", {
      as: this.as,
      body,
    });
    assert.equal(status, 200, text);
  }
  async read(): Promise<Mine> {
    const { status, text, headers } = await this.app.call("GET /api/v1/me/searches", {
      as: this.as,
    });
    assert.equal(status, 200, text);
    assert.equal(headers.get("cache-control"), "no-store");
    const body: unknown = JSON.parse(text);
    if (!isMine(body)) throw new Error("not a list");
    return body;
  }
  words = async (): Promise<string[]> => (await this.read()).searches.map(({ word }) => word);
  /** What the account may read for itself in the database. */
  rows = (): Promise<Row[]> =>
    this.app.s.as(this.as, "select word, at from app.searches where word is not null");
}
