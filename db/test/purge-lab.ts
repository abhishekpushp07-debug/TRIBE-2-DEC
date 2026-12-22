// A takedown from the database to the edge: the real outbox engine with the real handlers, against the double of a supplier.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach } from "node:test";
import { TestClock } from "@tribe/policy";
import {
  admin,
  asActor,
  built,
  type Json,
  newAccount,
  newDrama,
  type Row,
  rowsOf,
  type SeededAccount,
  wait,
  worker,
} from "./drama-lab.ts";
import { edgeEnv, folder, openDouble, type Signed, store, type Supplier } from "./edge-lab.ts";

export const { edgeHandlers } = await built("apps/worker/dist/src/watch/edge-purge.js");
export const { openPurge, signV4 } = await built("apps/worker/dist/src/watch/edge.js");
export const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");
const { Outbox } = await built("apps/worker/dist/src/outbox.js");

export const creator = await newAccount();
export const seed = (more = {}): Promise<Json> => newDrama(creator.id, { released: 6, ...more });
export const asCreator = (sql: string, values: unknown[] = []): Promise<Row[]> =>
  asActor(creator.id, sql, values);
export const events = (drama: string): Promise<Json> =>
  rowsOf(
    "select payload, state, attempts from app.outbox_events where topic = 'edge.purge' and subject_id = $1 order by created_at",
    [drama],
  );
export const packages = async (drama: string): Promise<Json> =>
  (
    await rowsOf(
      "select m.package from app.episodes e join app.media_assets m on m.id = e.media_id where e.drama_id = $1 order by e.number",
      [drama],
    )
  ).map((r: Row) => r.package);
export const hour = (): number => Math.floor(Date.now() / 1000) + 3600;
export const status = async (signed: Signed, file: string): Promise<number> =>
  (await fetch(`${signed.base}${file}${signed.query === "" ? "" : `?${signed.query}`}`)).status;

/** Engines a test left running, stopped again whether it passed or not. */
const running: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const stop of running.splice(0)) await stop();
});
/** The outbox engine, polling as the worker does, until it is stopped. */
export function engine(handlers: Row): () => Promise<void> {
  const clock = { now: () => new Date() };
  const outbox = new Outbox(worker, clock, "w-edge", handlers, {
    leaseMs: 30_000,
    batch: 5,
    maxAttempts: 5,
    backoffMs: 100,
  });
  const state = { on: true };
  const poll = async () => {
    while (state.on) {
      for (const job of await outbox.claim()) await outbox.process(job);
      await wait(100);
    }
  };
  const done = poll();
  const stop = () => {
    state.on = false;
    return done;
  };
  running.push(stop);
  return stop;
}
/** The same engine, stepped by hand on a clock of its own. */
export function stepped(
  handlers: Row,
  limits: { batch: number; maxAttempts: number },
): { outbox: Json; clock: TestClock } {
  const clock = new TestClock(new Date(Date.now() + 1000));
  const outbox = new Outbox(worker, clock, "w-step", handlers, {
    leaseMs: 30_000,
    backoffMs: 1000,
    ...limits,
  });
  return { outbox, clock };
}
/** Milliseconds until the check holds; within the 60 seconds of the rule. */
export async function refusedAfter(check: () => Promise<boolean>): Promise<number> {
  const from = performance.now();
  while (!(await check())) {
    assert.ok(performance.now() - from < 60_000, "refused within 60 s");
    await wait(10);
  }
  return Math.round(performance.now() - from);
}

/** An edge with the block list and a running worker, and passes as the API makes and records them. */
export interface BlockSite {
  give: (who: SeededAccount, drama: Json, session?: string) => Promise<Signed & { number: string }>;
  free: (drama: Json, at: number) => Signed;
  end: () => Promise<void>;
}
export async function blockSite(supplier: Supplier = "cloudfront"): Promise<BlockSite> {
  const env = await edgeEnv(supplier);
  await openDouble(env);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  const end = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
  return {
    end,
    give: async (who, drama, session) => {
      const number = randomBytes(8).toString("hex");
      await admin.query(
        // The day is the one in India on which the pass ends, as playback/pass.ts writes it: in UTC it is another from 18:30 on.
        `insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at)
         select (ends at time zone 'Asia/Kolkata')::date, $1, $2, $3, $4, ends from (select now() + interval '1 hour' as ends) e`,
        [number, who.id, drama.id, session ?? null],
      );
      return { number, ...openEdge(env)(["p", drama.id, ""].join("/"), hour(), number) };
    },
    free: (drama, at) =>
      openEdge(env)(["p", drama.id, drama.episodes[at].package, ""].join("/"), hour()),
  };
}
export const list = async (): Promise<Json> =>
  JSON.parse(await readFile(join(folder, "edge/blocked.json"), "utf8"));
export const file = (drama: Json): string => [drama.episodes[5].package, "master.m3u8"].join("/");
