// VD-501: what a phone may say in one call. A bad record is set aside with its reason and never takes its neighbours with it.
import { isId } from "../shared";
import {
  faultOf,
  fits,
  type Guards,
  type Json,
  like,
  listOf,
  maybe,
  oneOf,
  type Said,
  upTo,
} from "./check";
import type { Claims } from "./ticket";

const DAY = 86_400_000;
/** Older records are history, not numbers: app.beacons() draws the same line. */
const COUNTED = 7 * DAY;
const OLDEST = 30 * DAY;
const INT4 = 2 ** 31 - 1;
const ANY = upTo(Number.MAX_SAFE_INTEGER);

// The words of a call. The contract names them from here.
export const SOURCES = ["feed", "search", "share", "channel", "next", "list", "alert", "other"];
export const OUTCOMES = ["playing", "finished", "left", "failed"];
export const SIGNALS = [
  "wall_seen",
  "wall_tapped",
  "tell_me",
  "card_seen",
  "card_tapped",
  "start_intent",
  "comments_opened",
];
export const FAULTS = ["crash", "hang", "kill"];
const isSource = oneOf(SOURCES);
/** The name of a door. One that we do not know belongs to a newer app: its record is kept, under "other". */
const isDoor = like(/^[a-z][a-z_-]{0,19}$/u);
// The name of a field is also the reason under which its fault is counted.
const BEACON = {
  id: isId,
  episode: isId,
  at: ANY,
  play: ANY,
  watched: upTo(900_000),
  played: upTo(3_600_000),
  from: upTo(INT4),
  to: upTo(INT4),
  start: maybe(upTo(120_000)),
  waited: maybe(upTo(120_000)),
  stall: upTo(900_000),
  quality: maybe(upTo(4320, 1)),
  cover: maybe(upTo(99)),
  source: isDoor,
  first: maybe(isDoor),
  outcome: oneOf(OUTCOMES),
  share: maybe(like(/^[A-Za-z0-9]{1,16}$/u)),
};
const SIGNAL = {
  id: isId,
  at: ANY,
  kind: oneOf(SIGNALS),
  drama: isId,
  episode: maybe(isId),
};
const CARDS = { id: isId, at: ANY, list: like(/^[A-Za-z0-9._-]{1,40}$/u), shown: listOf(30, 1) };
const isVersion = like(/^\d{1,5}(?:\.\d{1,5}){0,2}$/u);
/** `place` is the kind of error and the line of our own code, `NullPointerException dev.tribe.app.feed.Page:57`: never a sentence. */
const FAULT = {
  id: isId,
  at: ANY,
  app: isVersion,
  kind: oneOf(FAULTS),
  place: maybe(like(/^[A-Za-z_$][\w$]{0,79}(?: [A-Za-z_$][\w$.]{0,159}:\d{1,6})?$/u)),
};
const SHOWN = { drama: isId, place: upTo(9_999), cover: maybe(upTo(99)) };

const CALL = {
  /** The phone's clock when it sent the call. */
  sent: ANY,
  beacons: maybe(listOf(20)),
  signals: maybe(listOf(20)),
  faults: maybe(listOf(20)),
};
const isNet = oneOf(["wifi", "5g", "4g", "3g", "2g", "cable", "other"]);
const isPhone = oneOf(["low", "mid", "high", "tv", "web", "other"]);
const isSupplier = oneOf(["cloudfront", "bunny", "saved", "other"]);

/** Said once for a call, stored on every record of it. */
interface Setting {
  region: string;
  app: string | null;
  net: string | null;
  phone: string | null;
  supplier: string | null;
}
interface Row<T> {
  viewer: string;
  /** When it happened, by our clock. */
  ms: number;
  said: T;
}
/** `counted`: whether it may add to the public numbers. It moves the viewer's place in any case. */
export type Beacon = Row<Said<typeof BEACON>> & { call: Setting; counted: boolean };
export type Signal = Row<Said<typeof SIGNAL>>;
export type Fault = Row<Said<typeof FAULT>>;
export type Cards = Row<{ id: string; list: string; shown: Said<typeof SHOWN>[] }>;
export interface Batch {
  beacons: Beacon[];
  signals: Signal[];
  cards: Cards[];
}
export interface Call extends Batch {
  /** What ended the app on this phone since its last call. */
  faults: Fault[];
  /** Records in the call, good or bad: what the budget is charged. */
  sent: number;
  dropped: number;
  late: number;
  reasons: Map<string, number>;
}
export interface From {
  claims: Claims;
  region: string;
  now: number;
}

/** Reads the records of one call and keeps the count of what was set aside. */
class Reader {
  readonly call: Call;
  private readonly from: From;
  /** What to add to the phone's clock: it says when it sent the call, and we know when that was. */
  private readonly shift: number;

  constructor(from: From, sent: number) {
    this.from = from;
    this.shift = from.now - sent;
    this.call = {
      beacons: [],
      signals: [],
      cards: [],
      faults: [],
      sent: 0,
      dropped: 0,
      late: 0,
      reasons: new Map(),
    };
  }

  /** The checked record with its corrected time, or null after counting why not. */
  read<G extends Guards>(value: unknown, guards: G): Row<Said<G>> | null {
    this.call.sent++;
    if (!fits(value, guards)) return this.drop(faultOf(value, guards) ?? "shape");
    const { claims, now } = this.from;
    const ms = Math.min(now, Number(value.at) + this.shift);
    if (ms < now - OLDEST) return this.drop("at");
    if (ms > claims.expires * 1000) return this.drop("ticket"); // watched after the ticket had ended
    this.count("field", Object.keys(value).filter((name) => !Object.hasOwn(guards, name)).length);
    if (ms < now - COUNTED) this.call.late++;
    return { viewer: claims.viewer, ms, said: value };
  }
  count(reason: string, n: number): void {
    if (n > 0) this.call.reasons.set(reason, (this.call.reasons.get(reason) ?? 0) + n);
  }
  private drop(reason: string): null {
    this.call.dropped++;
    this.count(reason, 1);
    return null;
  }

  cards(value: unknown): Cards[] {
    const row = this.read(value, CARDS);
    if (!row) return [];
    const shown = row.said.shown.filter((card) => fits(card, SHOWN));
    this.count("shown", row.said.shown.length - shown.length);
    return shown.length > 0
      ? [{ ...row, said: { id: row.said.id, list: row.said.list, shown } }]
      : [];
  }
}

/** A word we know, or "other". */
const known = (isWord: ReturnType<typeof oneOf>, value: unknown): string =>
  isWord(value) ? value : "other";
/** Null when the phone said nothing. */
const maybeKnown = (isWord: ReturnType<typeof oneOf>, value: unknown): string | null =>
  value === undefined || value === null ? null : known(isWord, value);
const settingOf = (body: Json, region: string): Setting => ({
  region,
  app: isVersion(body.app) ? body.app : null,
  net: maybeKnown(isNet, body.net),
  phone: maybeKnown(isPhone, body.phone),
  supplier: maybeKnown(isSupplier, body.supplier),
});

/** Null: this is not a call at all, or an empty one. */
export function parseCall(body: unknown, from: From): Call | null {
  if (!fits(body, CALL)) return null;
  const reader = new Reader(from, body.sent);
  const setting = settingOf(body, from.region);
  const { call } = reader;
  call.beacons = (body.beacons ?? []).flatMap((item) => {
    const row = reader.read(item, BEACON);
    if (!row) return [];
    const doors = {
      source: known(isSource, row.said.source),
      first: maybeKnown(isSource, row.said.first),
    };
    return [{ ...row, said: { ...row.said, ...doors }, call: setting, counted: true }];
  });
  call.signals = (body.signals ?? []).flatMap((item) => reader.read(item, SIGNAL) ?? []);
  if (body.cards !== undefined) call.cards = reader.cards(body.cards);
  call.faults = (body.faults ?? []).flatMap((item) => reader.read(item, FAULT) ?? []);
  return call.sent > 0 ? call : null;
}
