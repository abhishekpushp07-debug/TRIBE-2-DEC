// VD-520: the one way out for pushes. A supplier's adapter implements PushSender; nothing else knows its protocol.
import type { Allowed } from "../safety/consent";

export interface PushMessage {
  /** Our id of the phone. */
  device: string;
  address: string;
  /** One tag per release or notice: a phone that gets the message twice shows it once. */
  tag: string;
  /** Ids and names of public things, or of the creator's own; the phone words the alert in its own language. */
  data: EpisodeAlert | DecisionAlert;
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
/** A message whose address is still sealed. */
export interface Phone extends Pick<PushMessage, "tag" | "data"> {
  id: string;
  key_id: string;
  sealed: string;
}
/** Hands messages over and answers the devices whose address is dead. It throws when none was taken. The signal ends a call
 * that takes too long. It takes only what the question of consent let through (VD-718.02). */
export type PushSender = (
  messages: Allowed<PushMessage>[],
  signal: AbortSignal,
) => Promise<{ dead: string[] }>;
