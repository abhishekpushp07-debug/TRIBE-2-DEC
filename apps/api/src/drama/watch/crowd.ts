// VD-501.08 and VD-507.08: how much one ticket may send, and how much the guests behind one address add to the public numbers in a
// day. Kept in memory, so for this process alone; a day here begins at midnight UTC.
import { network } from "../../http";
import { log } from "../../log";
import { type Held, sayPlace } from "../playback/places";
import { Refusal } from "./answer";
import { intake } from "./intake";
import { Budget, now } from "./limit";
import type { Call } from "./parse";
import type { Claims } from "./ticket";

const DAY = 86_400;
const A_MINUTE = 120;
const minute = new Budget(60, 200_000);
const day = new Budget(DAY, 500_000);

/**
 * In views: one for a guest, an episode and an India day. A mobile network puts up to 5,000 phones behind one address, and 40
 * episodes are an hour of watching for each of them; a hostel of 1,000 people stays far below. A script gets no further.
 */
const VIEWS = 200_000;
const INDIA_MS = 19_800_000;
interface View {
  viewer: string;
  episode: string;
  ms: number;
}

export class Crowd {
  private readonly views = new Budget(DAY, 100_000);
  /** The views under way: a phone sends a record every half minute, and only the first one of a view is charged. */
  private readonly known = new Budget(DAY, 100_000);
  private readonly told = new Budget(DAY, 10_000);

  /** Whether a record may count. Nobody is refused past the limit, and what is over it stays over it. */
  counts(address: string, { viewer, episode, ms }: View): boolean {
    const line = network(address);
    const date = Math.floor((ms + INDIA_MS) / (DAY * 1000));
    const view = [viewer.slice(-12), episode.slice(-12), date].join("");
    if (this.known.take(view, 1, 1) > 0 || this.views.take(line, 1, VIEWS) === 0) return true;
    this.known.giveBack(view, 1, now());
    if (this.told.take(line, 1, 1) === 0) log("watch_crowd", { views: VIEWS });
    return false;
  }
}
export const crowd = new Crowd();

export function book({ viewer, beacons }: Claims, call: Call): void {
  const soon = minute.take(viewer, call.sent, A_MINUTE);
  const wait = soon > 0 ? soon : day.take(viewer, call.sent, beacons);
  if (wait > 0) throw new Refusal("RATE_LIMITED", wait);
}

/**
 * Stores a call that is booked. The address is charged only here, so what a ticket may not send costs its neighbours nothing; an
 * account needed a phone number, so members always count. What the database did not take costs the phone nothing either: it keeps
 * those records and brings them again. The answer is what became of the phone's place, when it said something of it.
 */
export async function store(claims: Claims, call: Call, address: string): Promise<Held | null> {
  const at = now();
  for (const b of call.beacons) {
    const view = { viewer: b.viewer, episode: b.said.episode, ms: b.ms };
    b.counted = claims.member || crowd.counts(address, view);
  }
  const said = claims.member ? call.place : null;
  try {
    const [, held] = await Promise.all([intake.add(call), said && sayPlace(claims.viewer, said)]);
    return held;
  } catch (error) {
    for (const budget of [minute, day]) budget.giveBack(claims.viewer, call.sent, at);
    throw error;
  }
}
