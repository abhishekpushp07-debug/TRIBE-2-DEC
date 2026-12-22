// The worker minute by minute on the clock of a Phones: what rings, and when.
import type { PoolClient } from "pg";
import { watchCases } from "../../apps/worker/dist/src/safety/alerts.js";
import { pushPage } from "../../apps/worker/dist/src/social/push.js";
import type { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { inIndia } from "./safety-clock.ts";
import type { Phones } from "./safety-phones.ts";
import { shift } from "./safety-worker.ts";

export { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";

/** From this minute in India up to that one. No sender: every call to it fails. */
export interface Span {
  from: string;
  to: string;
  sender: TestSender | null;
}
const NO_SENDER = "no sender answers";
const down = (): Promise<never> => Promise.reject(new Error(NO_SENDER));
const unheard = (error: unknown): void => {
  if (!(error instanceof Error) || !error.message.includes(NO_SENDER)) throw error;
};
type Sent = TestSender["sent"];
/** Runs `turn` in each minute and hands over what left in it. */
async function* minutes(
  { world }: Phones,
  { from, to, sender }: Span,
  turn: (now: Date) => Promise<unknown>,
): AsyncGenerator<{ now: Date; sent: Sent }> {
  const sent = sender?.sent ?? [];
  for (let ms = inIndia(from).getTime(); ms < inIndia(to).getTime(); ms += 60_000) {
    const now = new Date(ms);
    await world.clock.stop(now);
    const before = sent.length;
    await turn(now);
    yield { now, sent: sent.slice(before) };
  }
}

/** The pushes to creators; answers the minutes in which something left. */
export async function pushes(phones: Phones, span: Span): Promise<Date[]> {
  const { outbox } = shift(phones.world.served.db);
  const work = <T>(fn: (c: PoolClient) => Promise<T>): Promise<T> => outbox.tx("social", fn);
  const pushing = { work, send: span.sender?.send ?? down, keys: phones.keys };
  const at: Date[] = [];
  const turns = minutes(phones, span, (now) => pushPage(pushing, now).catch(unheard));
  for await (const { now, sent } of turns) if (sent.length > 0) at.push(now);
  return at;
}

/** A call of a case to one of the staff. */
export interface Called {
  /** The minute in India: "02:45". */
  at: string;
  alert: string;
  case: string;
  /** The account behind the phone. */
  who: string;
}
const inMinutes = new Intl.DateTimeFormat("en-GB", {
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
function calledBy(phones: Phones, at: string, { data, device }: Sent[number]): Called {
  if (data.kind !== "case") throw new Error(`a ${data.kind} among the calls of cases`);
  const who = phones.owners.get(device) ?? "unknown";
  return { at, alert: data.alert, case: data.case_id, who };
}
/** The watch over the cases by two new workers at once; answers every call that reached a phone. */
export async function callsOf(phones: Phones, span: Span): Promise<Called[]> {
  const { db } = phones.world.served;
  const workers = [shift(db), shift(db)];
  const rings = { send: span.sender?.send ?? down, keys: phones.keys };
  const log = (msg: string, fields: object): void => {
    phones.log.push(JSON.stringify({ msg, ...fields }));
  };
  const turn = async (now: Date): Promise<void> => {
    const both = workers.map(({ outbox, clock }) => {
      clock.set(now);
      return watchCases(outbox, clock, { log, rings }).catch(unheard);
    });
    await Promise.all(both);
  };
  const called: Called[] = [];
  for await (const { now, sent } of minutes(phones, span, turn))
    called.push(...sent.map((message) => calledBy(phones, inMinutes.format(now), message)));
  return called;
}
/** The phones that a sender reached, each as often as it was reached. */
export const reached = (sender: TestSender): string[] => sender.sent.map((m) => m.device).sort();
