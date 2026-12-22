// The verified mark as creators, staff and viewers meet it: the API with its feed, two staff members, and every place that
// shows a channel.
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { type Answer, creator, key } from "./drama-api.ts";
import type { Account } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";
import { plant } from "./feed-world.ts";
import { type Row, hiring, rowsOf } from "./safety-kit.ts";

const COMMENT = `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, plain, state)
  select gen_random_uuid(), e.id, e.drama_id, e.owner_id, e.owner_id, 'good', 'good', 'shown' from app.episodes e where e.drama_id = $1
  returning episode_id as id`;

export interface Shown {
  account: Account;
  id: string;
  handle: string;
  name: string;
  drama: string;
  episode: string;
}
const isRow = (x: unknown): x is Row => typeof x === "object" && x !== null;
const rowOf = (x: unknown): Row => (isRow(x) ? x : {});

/** Reads until it is so, for a minute at most. */
async function until(read: () => Promise<unknown>, wanted: unknown): Promise<void> {
  const end = Date.now() + 60_000;
  let now = await read();
  while (!isDeepStrictEqual(now, wanted) && Date.now() < end) {
    await pause(200);
    now = await read();
  }
  assert.deepEqual(now, wanted, "within 60 s");
}

export class MarkApp {
  readonly app: FeedApp;
  readonly ann: Account;
  readonly ben: Account;

  private constructor(app: FeedApp, ann: Account, ben: Account) {
    this.app = app;
    this.ann = ann;
    this.ben = ben;
  }
  static async open(...given: Parameters<typeof FeedApp.open>): Promise<MarkApp> {
    const app = await FeedApp.open(...given);
    const hire = hiring((sql, args) => app.s.seed(sql, args), new Map());
    return new MarkApp(app, await hire(["reviewer"]), await hire(["senior"]));
  }

  async ask(route: string, as?: Account, body?: object): Promise<{ status: number; body: Row }> {
    const { status, text } = await this.app.call(route, { as, key: key(), ...(body && { body }) });
    return { status, body: rowOf(JSON.parse(text)) };
  }
  /** One staff member's word about the mark of a channel. */
  mark(who: Account, id: string, more: object = {}): Promise<{ status: number; body: Row }> {
    const body = { on: true, reason: "papers_seen", ...more };
    return this.ask(`POST /api/v1/staff/channels/${id}/mark`, who, body);
  }
  async rename(account: Account, name: string): Promise<Answer> {
    const mine = await this.app.call("GET /api/v1/me/channel", { as: account });
    const change = { as: account, match: mine.body.revision, body: { name } };
    return this.app.call("PATCH /api/v1/me/channel", change);
  }
  /** The milliseconds until a creator has the answer to a new name. */
  async timed(account: Account, name: string): Promise<number> {
    const mine = await this.app.call("GET /api/v1/me/channel", { as: account });
    const change = { as: account, match: mine.body.revision, body: { name } };
    const start = performance.now();
    const { status, text } = await this.app.call("PATCH /api/v1/me/channel", change);
    assert.ok(status === 200 || status === 202, `${name}: ${text}`);
    return performance.now() - start;
  }
  /** A new channel of a new person, under this name. */
  async channel(
    name: string,
  ): Promise<{ account: Account; id: string; handle: string; name: string }> {
    const { account, handle, channel } = await creator(this.app.s, this.app.call);
    assert.equal((await this.rename(account, name)).status, 200, name);
    return { account, handle, name, id: channel.id };
  }
  /** One with a drama in the feed and a comment of its own under it. */
  async shown(name: string): Promise<Shown> {
    const made = await this.channel(name);
    const [drama = ""] = await plant(this.app.s, [{ channel: made.id }]);
    await this.app.s.seed("update app.dramas set title = 'Neela Aasman' where id = $1", [drama]);
    const [comment] = await this.app.s.seed(COMMENT, [drama]);
    await this.app.build(0);
    return { ...made, drama, episode: comment?.id ?? "" };
  }
  /** What every place that shows the channel says about its mark. */
  private async said({ handle, name, id, drama, episode }: Shown): Promise<Row> {
    const read = async (route: string) => (await this.ask(`GET /api/v1/public/${route}`)).body;
    const card = (list: Row) => rowOf(rowsOf(list.dramas).find((d) => d.id === drama)?.channel);
    const found = await read(`search?q=${encodeURIComponent(name)}`);
    const [comment] = rowsOf((await read(`episodes/${episode}/comments`)).items);
    return {
      page: (await read(`channels/${handle}`)).verified,
      drama: rowOf((await read(`dramas/${drama}`)).channel).verified,
      feed: card(await read("feed?language=hi")).verified,
      search: rowsOf(found.channels).find((c) => c.id === id)?.verified,
      found: card(await read("search?q=neela%20aasman")).verified,
      comment: rowOf(comment?.by).verified,
    };
  }
  /** Asks until all places say it, for a minute at most. */
  allSay(c: Shown, on: boolean): Promise<void> {
    const places = ["page", "drama", "feed", "search", "found", "comment"];
    const wanted = Object.fromEntries(places.map((place) => [place, on]));
    return until(() => this.said(c), wanted);
  }
  /** Asks until the page of a channel shows this name, for a minute at most. */
  shows(handle: string, name: string): Promise<void> {
    const page = `GET /api/v1/public/channels/${handle}`;
    return until(async () => (await this.ask(page)).body.name, name);
  }
}
