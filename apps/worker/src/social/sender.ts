// VD-520: the one way out for pushes. A supplier's adapter implements PushSender; nothing else knows its protocol.
export interface PushMessage {
  /** Our id of the phone. */
  device: string;
  address: string;
  /** One tag per release or notice: a phone that gets the message twice shows it once. */
  tag: string;
  /** May wake a phone that lies still. Only for what the phone shows: a supplier slows an app that wakes it for nothing. */
  urgent: boolean;
  /** Ids and names of public things, or of the creator's own; the phone words the alert in its own language. */
  data: News & {
    /** The device again: the phone drops an alert for the person who was signed in on it before. */
    to: string;
    tag: string;
    /** From then on it is no news, and neither the supplier nor the phone delivers it. */
    until: string;
  };
}
export interface News {
  kind: "episode" | "held" | "failed";
  drama_id: string;
  episode_id: string;
  title: string;
  number: number;
  /** Why a creator's release is held or failed: a rule's name, not a sentence. */
  note?: string;
}
/** A message whose address is still sealed. */
export interface Phone {
  tag: string;
  data: News;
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
