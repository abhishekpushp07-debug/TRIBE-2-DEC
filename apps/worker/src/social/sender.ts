// VD-520: the one way out for pushes. A supplier's adapter implements PushSender; nothing else knows its protocol.

/** An episode as an alert shows it: ids and names of public things, or of the creator's own. */
export interface Named {
  drama_id: string;
  episode_id: string;
  title: string;
  number: number;
  /** The address of the drama's picture; null when it has none for a lock screen. */
  cover: string | null;
}
/** What the phone words in its own language. No person and no text of a comment is in it: such an alert is a neutral line. */
export type PushData =
  | ({ kind: "episode" } & Named)
  | ({ kind: "premiere"; starts_at: string } & Named)
  /** note: why a creator's release is held or failed, a rule's name and not a sentence. */
  | ({ kind: "held" | "failed"; note: string } & Named)
  | {
      kind: "reply" | "mention" | "heart";
      drama_id: string;
      episode_id: string;
      comment_id: string;
    }
  | { kind: "sign_in" }
  /** Something was decided about the creator's work. What and why is read in the app: the supplier learns neither. */
  | { kind: "decision" | "strike"; notice_id: string }
  /** All that waited, in one line: up to three dramas by name, and how many events of each kind. */
  | { kind: "digest"; dramas: Named[]; counts: Record<string, number> };

export interface PushMessage {
  /** Our id of the phone. */
  device: string;
  address: string;
  /** One tag per release, notice or line: a phone that gets the message twice shows it once. */
  tag: string;
  data: PushData & Envelope;
  /** May wake a phone that lies still. Only for what the phone shows: a supplier slows an app that wakes it for nothing. */
  urgent: boolean;
  /** Of no use after this: a phone that was off until then does not get it. */
  ends_at: Date;
}
/** What the phone itself checks before it shows anything. */
export interface Envelope {
  /** The device: an alert for the person who was signed in on this phone before is dropped. */
  to: string;
  tag: string;
  until: string;
}
/** A message whose address is still sealed; `send` is its row in app.push_sends. */
export interface Phone extends Pick<PushMessage, "tag" | "ends_at"> {
  id: string;
  data: PushData;
  send: string;
  key_id: string;
  sealed: string;
}
/** What the supplier did not take: devices whose address is dead, and those it takes at a later try. */
export interface Untaken {
  dead: string[];
  later?: string[];
}
/** Hands messages over. It throws when none was taken. The signal ends a call that takes too long. */
export type PushSender = (messages: PushMessage[], signal: AbortSignal) => Promise<Untaken>;
