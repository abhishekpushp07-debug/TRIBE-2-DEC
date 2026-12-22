// The worker's jobs for words, bound to the test's own worker.
import assert from "node:assert/strict";
import type { PoolClient } from "pg";
import type { Stage } from "./drama.ts";
import { type SearchApp, openSearch } from "./search-app.ts";

const missing = (): never => assert.fail("the worker's jobs for words exist");
const lists = () => import("../../apps/worker/dist/src/feed/trending-words.js").catch(missing);
const own = () => import("../../apps/worker/dist/src/feed/search-own.js").catch(missing);
const staff = () => import("../../apps/worker/dist/src/feed/search-staff.js").catch(missing);

const DAY = 86_400_000;
export interface Word {
  word: string;
  people: number;
}
export class Jobs {
  private readonly desk: { pool: Stage["worker"]; worker: string };
  constructor(s: Stage) {
    this.desk = { pool: s.worker, worker: "test-worker" };
  }
  /** Counts the marks and writes both lists of every language. */
  build = async (): Promise<number> => (await lists()).buildWords(this.desk, new Date());
  /** The same as every five minutes, with the clock `ms` ahead: titles are read again only after an hour. */
  news = async (ms: number): Promise<void> => {
    const { NEWS, buildWords } = await lists();
    await buildWords(this.desk, new Date(Date.now() + ms), NEWS);
  };
  /** Drops the marks that are too old `days` from now. */
  turn = async (days: number): Promise<void> => {
    await (await lists()).turnMarks(this.desk, new Date(Date.now() + days * DAY));
  };
  endSearches = async (): Promise<number> => (await own()).endSearches(this.desk);
  async export(account: string): Promise<{ searches: readonly { word: string }[] }> {
    const { exportSearches } = await own();
    return this.inOne((client) => exportSearches(client, account));
  }
  async forget(account: string): Promise<void> {
    const { forgetSearches } = await own();
    await this.inOne((client) => forgetSearches(client, account));
  }
  takeOut = async (text: string): Promise<void> => {
    const { takeOut } = await staff();
    await takeOut(this.desk, { text, by: "staff-7", reason: "a private person" });
  };
  emptyWords = async (language: string): Promise<Word[]> =>
    (await staff()).emptyWords(this.desk, language);
  private async inOne<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const { inWorker } = await import("../../apps/worker/dist/src/feed/tx.js");
    return inWorker(this.desk, run);
  }
}
/** The search app with a worker's jobs beside it. */
export async function openWords(name: string): Promise<{ app: SearchApp; jobs: Jobs }> {
  const app = await openSearch(name);
  return { app, jobs: new Jobs(app.s) };
}
