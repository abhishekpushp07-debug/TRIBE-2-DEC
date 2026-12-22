// The feed behind both edges, as a phone meets it: pages through the double of the page edge, files through the double of the
// video edge, and the worker that takes things down.
import assert from "node:assert/strict";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { type Answer, PageEdge } from "../../scripts/drama/page-double.ts";
import { type EdgeEnv, type Signed, edgeEnv, get, openDouble, store as files } from "./edge-lab.ts";
import { type Card, FeedApp, isFeed } from "./feed-app.ts";
import { type Shelf, openShelf, takedowns } from "./feed-worker.ts";
import { release } from "./search-world.ts";

type Env = Record<string, string>;
const PARTS = ["master.m3u8", "360/000.m4s"];
const isSigned = (value: object | null): value is Signed => value !== null && "query" in value;

export class Front {
  readonly app: FeedApp;
  readonly pages: PageEdge;
  /** The processes behind the page edge, asked in turn. */
  readonly behind: Api[];
  readonly shelf: Shelf;
  /** Ends the worker, as when its database is away. */
  readonly halt: () => Promise<void>;
  private readonly env: Env;

  private constructor(
    app: FeedApp,
    shelf: Shelf,
    rest: { behind: Api[]; env: Env; edge: EdgeEnv },
  ) {
    this.app = app;
    this.shelf = shelf;
    this.behind = rest.behind;
    this.env = rest.env;
    this.halt = takedowns(app.s.worker, rest.edge, shelf);
    this.pages = new PageEdge((path) => this.origin(path));
  }

  static async open(tag: string): Promise<Front> {
    const [edge, shelf] = [await edgeEnv("cloudfront"), await openShelf()];
    await openDouble(edge);
    const behind: Api[] = [];
    const env: Env = { ...edge, ...shelf.env };
    const app = await FeedApp.open(
      tag,
      async (site) => {
        const api = await startApi(Object.assign(env, site));
        behind.push(api);
        return api;
      },
      buildFeed,
    );
    return new Front(app, shelf, { behind, env, edge });
  }

  /** One more process like the first. */
  more = (): Promise<Api> => startApi(this.env);

  /** Released dramas with their files at the video edge, in lists of their language. */
  async plant(count: number): Promise<string[]> {
    const made = Array.from({ length: count }, (_, i) => ({
      title: `Andhera ${i}`,
      channel: this.app.channel(i),
    }));
    const ids = await release(this.app.s, made);
    const rows = await this.app.s.seed(
      "select drama_id as id, package as word from app.media_assets where kind = 'episode' and drama_id = any ($1)",
      [ids],
    );
    for (const { id, word } of rows)
      for (const part of PARTS) await files.putJson(`p/${id}/${word ?? ""}/${part}`, part);
    await this.app.build(0);
    return ids;
  }

  /** One answer straight from a process. */
  async origin(path: string): Promise<Answer> {
    const api = this.behind.shift();
    if (!api) throw new Error("nothing stands behind the edge");
    this.behind.push(api);
    const r = await fetch(`${api.url}/api/v1/public/${path}`);
    return { status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) };
  }
  /** What a phone reads there through the edge. */
  async text(path: string): Promise<string> {
    const { status, body } = await this.pages.get(path);
    assert.equal(status, 200, path);
    return body.toString();
  }
  /** The cards of one page of a list, through the edge. */
  async cards(path: string): Promise<Card[]> {
    const page: unknown = JSON.parse(await this.text(path));
    if (!isFeed(page)) throw new Error("not a page of a list");
    return page.dramas;
  }
  /** How the video edge answers for the free episode of a card: its playlist, and its first part. */
  plays({ episode: { play } }: Card): Promise<number[]> {
    if (!isSigned(play)) throw new Error("the card has no address");
    return Promise.all(PARTS.map(async (part) => (await get(play, part)).status));
  }

  async close(): Promise<void> {
    await this.halt();
    for (const api of this.behind) await api.stop();
    await this.app.close();
    this.shelf.close();
  }
}
