// VD-718.02: the one question before every send and every use of a person's data. Anything but a readable yes is a no.
import type { PoolClient } from "pg";
import type { Outbox } from "./tx";
import type { Log } from ".";

type Purpose = "messages" | "suggestions" | "research" | "offers";
declare const asked: unique symbol;
/** What may go out. Only the two functions below make it, so a sender cannot be given anything else. */
export type Allowed<T> = T & { readonly [asked]: true };

const YES = `select d.id from app.devices d where d.id = any ($1::uuid[]) and app.may_use(d.account_id, $2)`;
/** Of these messages those for a phone whose owner says yes at this moment. Ask right before the send; a lookup that fails
 * throws, and nothing goes out. */
export async function allowed<T extends { device: string }>(
  c: PoolClient,
  purpose: Purpose,
  messages: T[],
): Promise<Allowed<T>[]> {
  const { rows } = await c.query<{ id: string }>(YES, [messages.map((m) => m.device), purpose]);
  const yes = new Set(rows.map((row) => row.id));
  return messages.filter((m): m is Allowed<T> => yes.has(m.device));
}
/** What a person must know of their own account or work: a removal, a strike, a held release. It never asks. */
export const service = <T extends { device: string }>(messages: T[]): Allowed<T>[] =>
  messages.filter((m): m is Allowed<T> => m.device !== "");

interface Use {
  account: string;
  purpose: Purpose;
}
/** The same question for one person, before their data is used. Here a failed lookup is a no with a log line. */
export async function mayUse(
  outbox: Outbox,
  { account, purpose }: Use,
  log: Log,
): Promise<boolean> {
  try {
    const { rows } = await outbox.tx("safety.consent", (c) =>
      c.query<{ yes: boolean }>("select app.may_use($1, $2) as yes", [account, purpose]),
    );
    return rows[0]?.yes === true;
  } catch (error) {
    log("consent_lookup_failed", { error: error instanceof Error ? error.message : "error" });
  }
  return false;
}
