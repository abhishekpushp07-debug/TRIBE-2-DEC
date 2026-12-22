// VD-520: the one way out for pushes. A supplier's adapter implements PushSender; nothing else knows its protocol.
import { openAddress, outbound } from "@tribe/policy";

export interface PushMessage {
  /** Our id of the phone. */
  device: string;
  address: string;
  /** One tag per release or notice: a phone that gets the message twice shows it once. */
  tag: string;
  /** Ids and names of public things, or of the creator's own; the phone words the alert in its own language. */
  data: EpisodeAlert | DecisionAlert | CaseAlert;
}
interface EpisodeAlert {
  kind: "episode" | "held" | "failed";
  drama_id: string;
  episode_id: string;
  title: string;
  number: number;
  /** Why a creator's release is held or failed: a rule's name, not a sentence. */
  note?: string;
}
/** Something was decided about the creator's work. What and why is read in the app: the supplier learns neither. */
interface DecisionAlert {
  kind: "decision" | "strike";
  notice_id: string;
}
/** A case that waits for one of the staff (VD-705): which one and which step, no word of what it is about. */
interface CaseAlert {
  kind: "case";
  case_id: string;
  alert: string;
}
/** A message whose address is still sealed. */
export interface Phone extends Pick<PushMessage, "tag" | "data"> {
  id: string;
  key_id: string;
  sealed: string;
}
/** Hands messages over and answers the devices whose address is dead. It throws when none was taken. The signal ends a call
 * that takes too long. */
export type PushSender = (
  messages: PushMessage[],
  signal: AbortSignal,
) => Promise<{ dead: string[] }>;

export interface Supplier {
  send: PushSender;
  /** The keys that open the sealed addresses. */
  keys: string;
  /** How long one call to the supplier may take: far less than the lease of its page. */
  limit_ms?: number;
  /** Hears how many phones of a page have an address this worker cannot open. */
  unread?: (phones: number) => void;
}
/** An address that the supplier calls dead is never used again. */
export const DEAD = "delete from app.devices where id = any ($1::uuid[])";

/** A supplier that never answers ends only its page, which goes out again when its lease ends. */
async function within<T>(ms: number, call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, refuse) => {
    timer = setTimeout(() => {
      refuse(new Error(`push: no answer after ${String(ms)} ms`));
      stop.abort();
    }, ms);
  });
  try {
    return await Promise.race([call(stop.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}
/** The messages of a page whose addresses this worker can open. A phone sealed with another key stays as it is, still owed:
 * another worker, or this one with the right setting, sends to it. */
function opened(
  { keys, unread }: Supplier,
  phones: Phone[],
): { sent: Phone[]; messages: PushMessage[] } {
  const sent: Phone[] = [];
  const messages: PushMessage[] = [];
  for (const phone of phones) {
    const address = openAddress(keys, phone);
    if (address === null) continue;
    sent.push(phone);
    messages.push({ device: phone.id, address, tag: phone.tag, data: phone.data });
  }
  if (phones.length > sent.length) unread?.(phones.length - sent.length);
  if (phones.length > 0 && sent.length === 0) throw new Error("push: no key opens this page");
  return { sent, messages };
}
/** One call for one page, outside every transaction. It throws when the supplier took none of it. */
export async function handOver(
  supplier: Supplier,
  phones: Phone[],
): Promise<{ sent: Phone[]; dead: string[] }> {
  const { sent, messages } = opened(supplier, phones);
  if (messages.length === 0) return { sent, dead: [] };
  const { send, limit_ms = 10_000 } = supplier;
  const call = () => within(limit_ms, (signal) => send(messages, signal));
  return { sent, dead: (await outbound("push", call)).dead };
}
