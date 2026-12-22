// VD-718.02: the one question before every send and every use of a person's data. Anything but a readable yes is a no.
import type { Outbox } from "../outbox";
import type { Log } from ".";

interface Use {
  account: string;
  purpose: "messages" | "suggestions" | "research" | "offers";
}
/** Ask it at the moment of the send, not when the message is written: a no in between then stops the message. */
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
