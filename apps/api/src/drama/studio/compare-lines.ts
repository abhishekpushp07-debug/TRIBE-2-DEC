// VD-617: the numbers of one drama or episode as a line of equal steps, and what can be said about several such lines together.
import type { Compared } from "@tribe/validators";

const HOUR = 3_600_000;
const LENGTH = { hour: HOUR, day: 24 * HOUR };
const FEW = 10;

export interface Span {
  readonly from: number;
  readonly to: number;
}
export interface Thing {
  readonly id: string;
  readonly title: string;
  /** The title of its drama, and its number there when it is an episode. */
  readonly drama: string;
  readonly number: number | null;
  /** Infinity: it is not out. */
  readonly released: number;
  /** When it could not be watched; no two of them meet. */
  readonly closed: readonly Span[];
}
export interface Counts {
  readonly starts: number;
  readonly views: number;
  readonly played_ms: number;
  readonly finishes: number;
  /** At least so many people were there; asked for hours alone. */
  readonly people: number;
}
export interface Numbers {
  /** By "id step"; a step without a row brought nothing in. */
  readonly counts: ReadonlyMap<string, Counts>;
  readonly countedTo: number;
}
interface Step extends Counts {
  /** Its place in the period, from 1. */
  readonly at: number;
  /** Open from its beginning to its end; or it came out in the middle of it; or it was hidden or held. */
  readonly state: "whole" | "part" | "closed";
}
export interface Line {
  readonly thing: Thing;
  readonly steps: readonly Step[];
  /** It was out for all of the period, and all of it is counted. */
  readonly complete: boolean;
}
const NOTHING: Counts = { starts: 0, views: 0, played_ms: 0, finishes: 0, people: 0 };

const shared = (a: Span, b: Span) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));

/** A day counts as closed from one hour on, and an hour from 2.5 minutes. */
function stateOf({ released, closed }: Thing, step: Span): Step["state"] {
  const away = closed.reduce((ms, gap) => ms + shared(gap, step), 0);
  if (away >= (step.to - step.from) / 24) return "closed";
  return step.from > released - HOUR ? "whole" : "part";
}
/** The steps that are over and in which it was out. */
export function lineOf(thing: Thing, asked: Compared, { counts, countedTo }: Numbers): Line {
  const { unit, units, from } = asked;
  const start = from === null ? thing.released : Date.parse(`${from}T00:00:00+05:30`);
  const steps = Array.from({ length: units }, (_, i) => ({
    at: i + 1,
    span: { from: start + i * LENGTH[unit], to: start + (i + 1) * LENGTH[unit] },
  }))
    .filter(({ span }) => span.to > thing.released && span.to <= countedTo)
    .map(({ at, span }) => ({
      ...(counts.get(`${thing.id} ${String(at)}`) ?? NOTHING),
      at,
      state: stateOf(thing, span),
    }));
  const complete = steps.length === units && steps.every((step) => step.state !== "part");
  return { thing, steps, complete };
}
interface Average {
  units: number;
  views: number;
  watched_ms: number;
}
/** What one whole step brings in; none was whole: null. */
export function averageOf({ steps }: Line): Average | null {
  const whole = steps.filter((step) => step.state === "whole");
  if (whole.length === 0) return null;
  const { views, watched_ms } = totalOf(whole);
  return {
    units: whole.length,
    views: Math.round((views / whole.length) * 10) / 10,
    watched_ms: Math.round(watched_ms / whole.length),
  };
}
interface Total {
  views: number;
  watched_ms: number;
  finish_share: number | null;
  /** The share that went on to the next episode: VD-612.05 counts it, until then it is not known. */
  next_share: number | null;
}
/** What some steps come to: the one rule for every number of the comparison. */
export function totalOf(steps: readonly Counts[]): Total {
  const all = (part: keyof Counts) => steps.reduce((sum, step) => sum + step[part], 0);
  const starts = all("starts");
  return {
    views: all("views"),
    watched_ms: all("played_ms"),
    finish_share: starts === 0 ? null : all("finishes") / starts,
    next_share: null,
  };
}

/** Who has most, over the steps in which every one of them was open; null when one is not finished yet, or two are equal. */
export function bestOf(lines: readonly Line[]): Record<keyof Total, string | null> {
  const open = (at: number) =>
    lines.every(({ steps }) => steps.some((step) => step.at === at && step.state === "whole"));
  const totals = lines.map(({ thing, steps }) => ({
    id: thing.id,
    ...totalOf(steps.filter(({ at }) => open(at))),
  }));
  const finished = lines.every((line) => line.complete);
  const best = (part: keyof Total) => {
    const top = Math.max(...totals.map((one) => one[part] ?? 0));
    const [first, second] = finished ? totals.filter((one) => one[part] === top) : [];
    return first && !second ? first.id : null;
  };
  return {
    views: best("views"),
    watched_ms: best("watched_ms"),
    finish_share: best("finish_share"),
    next_share: best("next_share"),
  };
}

/** Hours that fewer than ten people watched show the evening of one of them: these are left out of the line. When all that is left
 * out is fewer than ten people, the total would give them away, so the next smallest hour goes too. */
export function hidden({ steps }: Line): ReadonlySet<number> {
  const out = new Set<number>();
  let people = 0;
  const busy = steps.filter((step) => step.starts > 0 || step.played_ms > 0);
  for (const step of busy.toSorted((a, b) => a.people - b.people)) {
    if (step.people >= FEW && (out.size === 0 || people >= FEW)) break;
    out.add(step.at);
    people += step.people;
  }
  return out;
}
