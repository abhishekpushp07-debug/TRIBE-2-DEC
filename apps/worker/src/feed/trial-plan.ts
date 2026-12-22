// VD-404 (plan 07): for which part of the viewers each drama of a trial pool is, so that it gets its first shows evenly and
// within hours, and none runs far past its 500 before the rollup sees it. It asks no clock: the same pool gives the same plan.

/** Shows of every new drama before its numbers decide alone. */
export const GOAL = 500;
/** A phone reads the whole pool of its language, so it stays small; the others wait. */
const POOL = 200;
/** Of one channel at the same time. */
const RUNNING = 5;

/** A drama whose trial is open; they come in the order of their release. */
export interface Open {
  readonly id: string;
  readonly channel_id: string;
  /** It may be shown now. */
  readonly shown: boolean;
  /** Counted until now, and until its share was last set. */
  readonly shows: number;
  readonly before: number;
  readonly share: number;
}
export interface Planned {
  readonly id: string;
  /** The part of all viewers it is for, from 0 to 1. */
  readonly share: number;
  /** Days until it has its shows; null while there are places enough. */
  readonly days: number | null;
}
export interface Since {
  /** Between this count and the last one. */
  readonly minutes: number;
  /** Shows of all trials in this language on one day. */
  readonly daily: number;
}

/** Shows a minute: four at the start, one at the end, because those of the last minutes are not counted yet. */
const pace = (shows: number): number => Math.max(1, (GOAL - shows) / 120);
/** Of a language nobody knows yet: more than its phones can be, so that the first share is too small and grows. */
const UNKNOWN = 50_000;
const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

/** How many people a minute would see a drama that is for everybody: as the last count tells, and never much less than before. */
function flow(running: readonly Open[], minutes: number): number {
  const had = running.filter(({ share }) => share > 0);
  const shared = sum(had.map(({ share }) => share)) * minutes;
  const gained = sum(had.map(({ shows, before }) => shows - before));
  const was = had.map(({ before, share }) => pace(before) / share);
  const usual = was.length > 0 ? Math.max(...was) : UNKNOWN;
  return Math.max(shared > 0 ? gained / shared : 0, usual * 0.8 ** minutes);
}

/** The first five of each channel, and of those the first 200. */
function poolOf(open: readonly Open[]): Open[] {
  const held = new Map<string, number>();
  const turn = ({ channel_id }: Open) => {
    const n = (held.get(channel_id) ?? 0) + 1;
    held.set(channel_id, n);
    return n <= RUNNING;
  };
  return open
    .filter(({ shown }) => shown)
    .filter(turn)
    .slice(0, POOL);
}

/** The pool of one language. Who is not in it has no share; when even the first drama is for everybody, places are short. */
export function plan(open: readonly Open[], { minutes, daily }: Since): Planned[] {
  const pool = poolOf(open);
  const people = flow(pool, minutes);
  const shares = new Map(pool.map((one) => [one.id, Math.min(1, pace(one.shows) / people)]));
  const short = shares.get(pool[0]?.id ?? "") === 1 && daily > 0;
  let ahead = 0;
  return open.map(({ id, shows }) => {
    ahead += GOAL - shows;
    return { id, share: shares.get(id) ?? 0, days: short ? Math.ceil(ahead / daily) : null };
  });
}
