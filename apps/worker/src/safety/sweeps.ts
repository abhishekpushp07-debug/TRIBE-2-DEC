// Rounds that keep the safety tables true (VD-703, VD-704, VD-707).
import type { Clock } from "@tribe/policy";
import { readWords } from "./lane";
import type { Outbox } from "./tx";
import type { Log } from ".";

/** A held mark that is missing is set; one without a reason is only named: this check never makes anything public. */
export async function checkHolds(outbox: Outbox, log: Log): Promise<void> {
  const { rows } = await outbox.tx("safety.holds", (c) =>
    c.query<{ ids: string[] }>("select app.check_holds() as ids"),
  );
  for (const drama of rows.flatMap((r) => r.ids)) log("held_without_reason", { drama });
}

// The year for an appeal is over; the words of a case live 180 days after its decision.
const CLOSE = `update app.cases c set state = 'closed' where c.state = 'decided' and c.decided_at < $1::timestamptz - interval '366 days'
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
const CHANGED = `delete from app.word_looks where drama_id in (select drama_id from app.word_looks limit 200)
  returning drama_id as id`;
/** VD-715.04: the titles and texts that changed since the last round. */
export async function lookAtWords(outbox: Outbox): Promise<void> {
  await outbox.tx("safety.words", async (c) => {
    for (const { id } of (await c.query<{ id: string }>(CHANGED)).rows) await readWords(c, id);
  });
}
/** VD-716.09: a public drama without one of the four ratings is held; each is named once. */
export async function holdUnrated(outbox: Outbox, log: Log): Promise<void> {
  const { rows } = await outbox.tx("safety.unrated", (c) =>
    c.query<{ drama: string }>("select app.hold_unrated() as drama"),
  );
  for (const { drama } of rows) log("drama_unrated", { drama });
}
/** The law wants every user reminded of the rules at least every three months. */
export async function remindRules(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.remind", (c) => c.query("select app.remind_rules($1)", [clock.now()]));
}
export async function tidy(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.tidy", (c) => c.query("select app.tidy_safety($1)", [clock.now()]));
}
