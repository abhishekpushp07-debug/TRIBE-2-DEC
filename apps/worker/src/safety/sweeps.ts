// Rounds that keep the safety tables true (VD-703, VD-704, VD-707).
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";
import type { Log } from ".";

/** A held mark that is missing is set; one without a reason is only named: this check never makes anything public. */
export async function checkHolds(outbox: Outbox, log: Log): Promise<void> {
  const { rows } = await outbox.tx("safety.holds", (c) =>
    c.query<{ ids: string[] }>("select app.check_holds() as ids"),
  );
  for (const drama of rows.flatMap((r) => r.ids)) log("held_without_reason", { drama });
}

// The year for an appeal is over, or the last one ended; the words of a case live 180 days after its decision.
const CLOSE = `update app.cases c set state = 'closed'
  where (c.state = 'appealed' or (c.state = 'decided' and c.decided_at < $1::timestamptz - interval '367 days'))
  and not exists (select from app.appeals a where a.case_id = c.id and a.outcome is null)`;
export async function closeOld(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.close", (c) => c.query(CLOSE, [clock.now()]));
  await outbox.tx("safety.words", (c) => c.query("select app.forget_words($1)", [clock.now()]));
}

/** 200 a turn until none is left; the function takes each row once, whichever worker comes. */
async function drain(outbox: Outbox, clock: Clock, call: string): Promise<void> {
  const some = async (): Promise<boolean> => {
    const { rows } = await outbox.tx(`safety.${call}`, (c) =>
      c.query<{ n: number }>(`select app.${call}($1) as n`, [clock.now()]),
    );
    return (rows[0]?.n ?? 0) > 0;
  };
  while (await some());
}
/** What a claim took down comes back after 21 days, unless a court order lies on it. */
export const returnClaims = (outbox: Outbox, clock: Clock): Promise<void> =>
  drain(outbox, clock, "return_claims");
/** A child-safety report on a file a person had cleared: nobody else looked within two minutes, so it is hidden. */
export const hideUnseen = (outbox: Outbox, clock: Clock): Promise<void> =>
  drain(outbox, clock, "hide_unseen");
/** The same bytes in another place: held too, each for its own person to look at. */
export const holdTwins = (outbox: Outbox, clock: Clock): Promise<void> =>
  drain(outbox, clock, "hold_twins");
/** The law wants every user reminded of the rules at least every three months. */
export async function remindRules(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.remind", (c) => c.query("select app.remind_rules($1)", [clock.now()]));
}
export async function tidy(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.tidy", (c) => c.query("select app.tidy_safety($1)", [clock.now()]));
}
