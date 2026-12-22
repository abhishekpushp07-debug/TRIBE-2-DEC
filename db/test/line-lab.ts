// VD-319: an API, an edge that writes its lines into a log, and the worker's finder of shared passes, on a clock that the test
// moves. What the finder closes goes the real way to the edge, in real time.
import { TestClock } from "@tribe/policy";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { guardOf } from "../../scripts/drama/limits-double.ts";
import { type LogGroup, startLog } from "../../scripts/drama/lines-double.ts";
import {
  ask,
  atEnd,
  boot,
  built,
  type Json,
  read,
  rowsOf,
  type SeededAccount,
  uuids,
  worker,
} from "./drama-lab.ts";
import { type EdgeEnv, edgeEnv, openDouble, type Signed, store } from "./edge-lab.ts";
import { edgeHandlers, engine, openPurge } from "./purge-lab.ts";

const { finder } = await built("apps/worker/dist/src/edge/shared.js");
export const { openLines } = await built("apps/worker/dist/src/edge/lines.js");

type Api = Awaited<ReturnType<typeof boot>>;
export interface LineSite {
  env: EdgeEnv;
  api: Api;
  edge: Awaited<ReturnType<typeof openDouble>>;
  log: LogGroup;
  clock: TestClock;
  /** One look of the finder, after so many ms; without them after a minute. */
  look: (after?: number) => Promise<void>;
  /** The look of one more worker on the same log and clock. */
  twin: () => () => Promise<boolean>;
  /** What the finder wrote into the worker's own log. */
  said: Json[];
}
/** The log of the edge can be read `late` ms after a line was written. */
export async function lineSite(late = 0): Promise<LineSite> {
  const env: EdgeEnv = {
    ...(await edgeEnv("cloudfront")),
    EDGE_LINES_GROUP: "/aws/cloudfront/function/edge-check",
    EDGE_LINES_URL: `http://127.0.0.1:${await freePort()}/`,
  };
  const clock = new TestClock(new Date());
  const time = () => clock.now().getTime();
  const log = await startLog(env, { time, late });
  atEnd(async () => {
    await Promise.resolve();
    log.close();
  });
  const guard = guardOf({ key: uuids(2).join(""), write: log.write, time });
  const said: Json[] = [];
  const note = (msg: string, more: object) => said.push({ msg, ...more });
  const parts = { pool: worker, worker: "w-finder", log: note, clock, lines: openLines(env) };
  const step = finder(parts);
  return {
    env,
    log,
    clock,
    said,
    twin: () => finder(parts),
    edge: await openDouble(env, { guard }),
    api: await boot({ ...env, DB_POOL_MAX: "4" }), // the test server has 50 connections for all files that run
    look: async (after = 60_000) => {
      clock.advance(after);
      await step();
    },
  };
}
/** The outbox of the worker, which brings the block list to the edge, until the test has ended or stops it. */
export const blocking = ({ env }: LineSite): (() => Promise<void>) =>
  engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
export const nothingWaits = (): Promise<Json> =>
  rowsOf("update app.outbox_events set state = 'done' where state = 'queued'");

/** The nth of many homes: an address of the old form or of the new one. */
export const home = (n: number): string =>
  n % 2 === 0
    ? [10, (n >> 16) & 255, (n >> 8) & 255, n & 255].join(".")
    : `2001:db8:${(n >> 16).toString(16)}:${(n & 65_535).toString(16)}::${(n % 99).toString(16)}`;
export const homes = (n: number, from = 0): string[] =>
  Array.from({ length: n }, (_, i) => home(from + i));

/** A file under an address, as a player at that home loads it; the status. */
export async function playAt(signed: Signed, file: string, ip: string): Promise<number> {
  const url = `${signed.base}${file}?${signed.query}`;
  const r = await fetch(url, { headers: { "x-from": ip } });
  await r.arrayBuffer();
  return r.status;
}
/** How many of the homes get each status. */
export async function playAll(
  signed: Signed,
  file: string,
  ips: readonly string[],
): Promise<Record<string, number>> {
  const statuses = await Promise.all(ips.map((ip) => playAt(signed, file, ip)));
  const count: Record<string, number> = {};
  for (const status of statuses) count[status] = (count[status] ?? 0) + 1;
  return count;
}
/** The playlist of the nth episode under the address of its whole drama. */
export const playlist = (drama: Json, n: number): string =>
  [drama.episodes[n - 1].package, "master.m3u8"].join("/");

/** The answer to a pass call after the age step on this phone; without `who` for a guest. */
export async function passFor(
  api: Api,
  drama: Json,
  who?: SeededAccount,
): Promise<{ status: number; body: Json }> {
  const one = who ? { who } : {};
  const step = { ...one, body: { age_confirmed: true } };
  const { ticket } = await read(await ask(api, "POST /api/v1/viewer/ticket", step));
  const r = await ask(api, `POST /api/v1/dramas/${String(drama.id)}/pass`, { ...one, ticket });
  return { status: r.status, body: await read(r) };
}
export const wholePass = async (api: Api, drama: Json, who: SeededAccount): Promise<Signed> =>
  (await passFor(api, drama, who)).body.passes[0];
export const notices = async (api: Api, who: SeededAccount): Promise<Json[]> =>
  (await read(await ask(api, "GET /api/v1/me/notices", { who }))).items;
