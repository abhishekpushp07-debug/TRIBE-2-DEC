// VD-520: the one way out for pushes. A supplier's adapter implements PushSender; nothing else knows its protocol.
export interface PushMessage {
  /** Our id of the phone. */
  device: string;
  address: string;
  /** One tag per release: a phone that gets the message twice shows it once. */
  tag: string;
  /** Ids and names of public things only; the phone words the alert in its own language. */
  data: { kind: "episode"; drama_id: string; episode_id: string; title: string; number: number };
}
/** Hands messages over and answers the devices whose address is dead. It throws when none was taken. */
export type PushSender = (messages: PushMessage[]) => Promise<{ dead: string[] }>;
