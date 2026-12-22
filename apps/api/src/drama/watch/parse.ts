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
import { isSign, type Sign } from "../playback/places";
import type { Claims } from "./ticket";

const DAY = 86_400_000;
/** Older records are history, not numbers: app.beacons() draws the same line. */
const COUNTED = 7 * DAY;
const OLDEST = 30 * DAY;
const INT4 = 2 ** 31 - 1;
const ANY = upTo(Number.MAX_SAFE_INTEGER);

const isSource = oneOf(["feed", "search", "share", "channel", "next", "list", "alert", "other"]);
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
  stall: upTo(900_000),
  quality: maybe(upTo(4320, 1)),
  cover: maybe(upTo(99)),
  source: isDoor,
  first: maybe(isDoor),
  outcome: oneOf(["playing", "finished", "left", "failed"]),
  share: maybe(like(/^[A-Za-z0-9]{1,16}$/u)),
};
const SIGNAL = {
  id: isId,
  at: ANY,
  kind: oneOf([
    "wall_seen",
    "wall_tapped",
    "tell_me",
    "card_seen",
    "card_tapped",
    "start_intent",
    "comments_opened",
  ]),
  drama: isId,
  episode: maybe(isId),
};
const CARDS = { id: isId, at: ANY, list: like(/^[A-Za-z0-9._-]{1,40}$/u), shown: listOf(30, 1) };
const SHOWN = { drama: isId, place: upTo(9_999), cover: maybe(upTo(99)) };

const CALL = {
  /** The phone's clock when it sent the call. */
  sent: ANY,
  beacons: maybe(listOf(20)),
  signals: maybe(listOf(20)),
};
const isVersion = like(/^\d{1,5}(?:\.\d{1,5}){0,2}$/u);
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
export type Cards = Row<{ id: string; list: string; shown: Said<typeof SHOWN>[] }>;
export interface Batch {
  beacons: Beacon[];
  signals: Signal[];
  cards: Cards[];
}
export interface Call extends Batch {
  /** Records in the call, good or bad: what the budget is charged. */
  sent: number;
  dropped: number;
  late: number;
  reasons: Map<string, number>;
  /** What the phone does with its place among the two of its account. */
  place: Sign | null;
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
      sent: 0,
      dropped: 0,
      late: 0,
      reasons: new Map(),
      place: null,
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
  if (isSign(body.place)) call.place = body.place;
  else reader.count("place", body.place === undefined ? 0 : 1);
  return call.sent > 0 ? call : null;
}
