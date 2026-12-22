// VD-913.01, VD-913.02, VD-913.08: what each figure says, how old it is, how bad it is, and the one sentence above them all. A
// figure that nobody has measured for a minute is unknown; it is never shown as zero.
import type {
  ReadLiveAnswer,
  ReadLiveFigure,
} from "../../../../packages/contracts/src/client.gen.ts";
import type { Played } from "../../../../scripts/drama/outside-play.ts";
import type { Texts } from "./texts.ts";

export type Name = keyof Texts["figures"];
export type Level = keyof Texts["levels"];
export type Verdict = keyof Texts["verdict"];
export interface Tile {
  level: Level;
  value: string;
  detail: string;
  /** How old it is, or since when it is unknown. */
  age: string;
}
/** The words, the time of now, and the moment at which the figures are judged: that of the picture when nothing newer comes. */
export interface Eyes {
  t: Texts;
  now: number;
  moment: number;
}

const FRESH_MS = 60_000;
/** The meters of the suppliers tell every five minutes. */
const MONEY_FRESH_MS = 360_000;
/** From where a figure is not good, and from where it is bad. */
function level(worse: number, warn: number, bad: number): Level {
  if (worse >= bad) return "bad";
  return worse >= warn ? "warn" : "good";
}
/** Nothing is said about a share before five went wrong: three failures of twenty at four in the morning are chance. */
const share = (percentWrong: number, of: number, limits: readonly [number, number]): Level =>
  (percentWrong * of) / 100 < 5 ? "good" : level(percentWrong, ...limits);
const HOUR_S = 3600;
const JUDGES: Record<Name, (value: number, basis: number) => Level> = {
  viewers: () => "good",
  success: (value, tries) => share(100 - value, tries, [0.5, 2]),
  start_p95: (ms, starts) => (starts < 20 ? "good" : level(ms, 1500, 3000)),
  stalls: (value, seconds) => (seconds < 600 ? "good" : level(value, 0.5, 2)),
  errors: (value, calls) => share(value, calls, [0.1, 1]),
  queue: (seconds) => level(seconds, 30, 120),
  orders: (open, secondsLeft) => {
    if (open === 0) return "good";
    return secondsLeft < HOUR_S ? "bad" : "warn";
  },
  room: (value) => level(value, 70, 85),
  money: () => "good",
};
/** Fewer plays than this that begin, and nobody says that people can watch. */
const MOST_FAIL = 50;

export const figureOf = ({ figures }: ReadLiveAnswer, name: string): ReadLiveFigure =>
  figures.find(({ figure }) => figure === name) ?? {
    figure: name,
    value: null,
    basis: null,
    at: null,
  };

export const digits = (n: number, most = 0): string =>
  n.toLocaleString("en-IN", { maximumFractionDigits: most });
export const percent = (n: number): string => `${digits(n, 2)}%`;

/** A length of time in its two largest units. */
export function span(seconds: number, { units }: Texts): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 90) return `${s} ${units.s}`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} ${units.min}`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} ${units.h} ${min % 60} ${units.min}`;
  return `${Math.floor(h / 24)} ${units.d}`;
}
const timeZone = "Asia/Kolkata";
const dayOf = (at: number) =>
  new Date(at).toLocaleDateString("en-IN", { timeZone, day: "numeric", month: "short" });
/** The time of day in India, with the day when it is not today. */
export function clock(at: number, now: number): string {
  const digits2 = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
  const time = new Date(at).toLocaleTimeString("en-IN", { timeZone, ...digits2 });
  return dayOf(at) === dayOf(now) ? time : `${dayOf(at)} ${time}`;
}

interface Seen {
  picture: ReadLiveAnswer;
  value: number;
  /** Of how many, or until when. */
  basis: number;
  t: Texts;
}
export const inSeconds = (ms: number, { units }: Texts): string =>
  `${digits(ms / 1000, 2)} ${units.s}`;
const counted =
  (name: "success" | "errors") =>
  ({ value, basis, t }: Seen): [string, string] => [
    percent(value),
    `${digits(basis)} ${t.details[name]}`,
  ];
const SAYS: Record<Name, (seen: Seen) => [value: string, detail: string]> = {
  viewers: ({ value, t }) => [digits(value), t.details.viewers],
  success: counted("success"),
  start_p95: ({ picture, value, t }) => {
    const middle = figureOf(picture, "start_p50").value ?? value;
    return [inSeconds(middle, t), `${t.details.start_p95}: ${inSeconds(value, t)}`];
  },
  stalls: ({ value, t }) => [percent(value), t.details.stalls],
  errors: counted("errors"),
  queue: ({ value, basis, t }) => [span(value, t), `${digits(basis)} ${t.details.queue}`],
  orders: ({ value, basis, t }) => {
    if (value === 0) return ["0", ""];
    const { late, orders } = t.details;
    return [digits(value), `${span(Math.abs(basis), t)} ${basis < 0 ? late : orders}`];
  },
  room: ({ value, t }) => [percent(value), t.details.room],
  money: ({ value, t }) => [`₹${digits(value / 100)}`, t.details.money],
};

export const NAMES: readonly Name[] = [
  ...(["viewers", "success", "start_p95", "stalls", "errors"] as const),
  ...(["queue", "orders", "room", "money"] as const),
];

/** What one of the nine tiles says. */
export function tileOf(picture: ReadLiveAnswer, name: Name, { t, now, moment }: Eyes): Tile {
  const { value, basis, at } = figureOf(picture, name);
  const measured = Date.parse(at ?? "");
  const fresh = name === "money" ? MONEY_FRESH_MS : FRESH_MS;
  const known = moment - measured <= fresh; // never true for a figure without a moment
  if (!known) {
    const since = at === null ? "" : `${t.since} ${clock(measured, now)}`;
    return { level: "unknown", value: t.unknown, detail: "", age: since };
  }
  const age = `${span((now - measured) / 1000, t)} ${t.ago}`;
  if (value === null) return { level: "good", value: "–", detail: t.details.nothing, age };
  const seen = { picture, value, basis: basis ?? 0, t };
  const [said, detail] = SAYS[name](seen);
  return { level: JUDGES[name](value, seen.basis), value: said, detail, age };
}

/** What the watcher's own try says alone. */
function fromOutside(played: Played | null): Verdict {
  if (played === null) return "unknown";
  if (!played.video) return "cannot";
  return played.api ? "can" : "some";
}
function fromFigures(picture: ReadLiveAnswer, eyes: Eyes): Verdict {
  const levels = (["success", "start_p95", "stalls"] as const).map(
    (name) => tileOf(picture, name, eyes).level,
  );
  if (levels[0] === "unknown") return "unknown";
  if (levels[0] === "bad" && Number(figureOf(picture, "success").value) < MOST_FAIL)
    return "cannot";
  return levels.some((one) => one === "warn" || one === "bad") ? "some" : "can";
}
/** Can people watch right now? `picture` is null when the figures are not of now. */
export function verdictOf(
  picture: ReadLiveAnswer | null,
  eyes: Eyes,
  played: Played | null,
): Verdict {
  const outside = fromOutside(played);
  if (picture === null || outside === "cannot") return outside;
  const inside = fromFigures(picture, eyes);
  return inside === "unknown" ? outside : inside;
}
