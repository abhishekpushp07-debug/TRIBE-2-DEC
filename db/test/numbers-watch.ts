// Watch records of many viewers for VD-509.01: late, repeated and out of order, with robots and creators who watch themselves.
import { randomInt, randomUUID } from "node:crypto";
import type pg from "pg";
import { pick, times } from "./numbers-lab.ts";

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
/** One record: viewer, episode, id, time, number of the play and how long it played. */
type Beat = [string, string, string, number, number, number];
export interface Audience {
  /** The episodes; the first five of them are hits. */
  episodes: readonly string[];
  viewers: readonly string[];
  /** Creators with an episode of their own: what they watch there counts nowhere. */
  owners: readonly [string, string][];
}

/** Most of it in the last minutes, some days late. Not within five minutes of midnight in India: which day such a play belongs
 * to has tests of its own (VD-507). */
function moment(): number {
  const back = pick([10, 10, 10, 10, 10, 10, 10, 2880, 2880, 8640]);
  const at = Date.now() - MINUTE - randomInt(back * MINUTE);
  return (at + 335 * MINUTE) % DAY < 10 * MINUTE ? at - 20 * MINUTE : at;
}
let plays = 0;
/** One play in so many records, ten seconds apart. */
function play(viewer: string, episode: string, lengths: number[]): Beat[] {
  plays += 1;
  const [number, start] = [plays, moment()];
  return lengths.map((ms, n) => [viewer, episode, randomUUID(), start + n * 10_000, number, ms]);
}
/** Forty plays of one viewer on one episode at one moment. */
function robot(episode: string, length: number): Beat[] {
  const [viewer, now] = [randomUUID(), Date.now() - 2 * MINUTE];
  return times(40, () => {
    plays += 1;
    return [viewer, episode, randomUUID(), now, plays, length];
  });
}
/** So many records in the order in which they arrive. One in ten comes a second time. */
export function beats({ episodes, viewers, owners }: Audience, count: number): Beat[] {
  // Ten plays of a quarter of a second are no view, however many follow; ten whole ones are one.
  const made = [250, 250, 250, 4000, 4000, 4000].flatMap((length) => robot(pick(episodes), length));
  for (const [owner, episode] of owners) made.push(...play(owner, episode, [9000]));
  while (made.length < count * 0.9) {
    const viewer = Math.random() < 0.2 ? randomUUID() : pick(viewers);
    const episode = pick(Math.random() < 0.3 ? episodes.slice(0, 5) : episodes);
    const lengths = times(1 + randomInt(3), () => 500 + randomInt(2500));
    made.push(...play(viewer, episode, lengths));
  }
  const again = times(count - made.length, () => pick(made));
  const mixed = [made, again].flatMap((some, late) =>
    some.map((beat): [number, Beat] => [late / 2 + Math.random(), beat]),
  );
  return mixed.toSorted(([a], [b]) => a - b).map(([, beat]) => beat);
}

const same = (type: string, values: string[]) =>
  values.map((value) => `array_fill(${value}::${type}, $7::int[])`).join(", ");
const words = ["'feed'", "'feed'", "'playing'", "null", "'UP'", "'1.0.0'", "'4g'", "'mid'"];
const SEND = `select app.beacons($1::uuid[], $2::uuid[], $3::uuid[], $4::bigint[], $5::bigint[], $6::int[], $6::int[],
  ${same("int", ["0", "3000", "200", "0"])}, ${same("smallint", ["540", "null"])},
  ${same("text", [...words, "'cloudfront'"])}, ${same("boolean", ["true"])})`;
/** The records arrive by the way the API stores them, a thousand at a time. */
export async function send(pool: pg.Pool, all: readonly Beat[]): Promise<void> {
  for (let from = 0; from < all.length; from += 1000) {
    const batch = all.slice(from, from + 1000);
    await pool.query(SEND, [
      ...times(6, (n) => batch.map((beat) => beat[n] ?? null)),
      [batch.length],
    ]);
  }
}
