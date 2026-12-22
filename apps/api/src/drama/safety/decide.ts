// The one decision of a case (VD-704): what goes, when not all of it does, and then the act itself, in one transaction.
import type { CaseDecideInput } from "@tribe/validators";
import type { Work } from "./staff";

const ONLY = "select app.case_only($1, $2, $3)";
const DECIDE = "select abs(v) as version, v < 0 as waits from app.case_decide($1, $2, $3, $4) v";

/** waits: nothing has happened yet, a second senior has to say yes. */
interface Decided {
  version: number;
  waits: boolean;
}
export const decision =
  (id: string, input: CaseDecideInput): Work =>
  async (c) => {
    const { version, decision: word, strike, only } = input;
    if (only !== undefined) await c.query(ONLY, [id, version, only]);
    const { rows } = await c.query<Decided>(DECIDE, [id, version, word, strike]);
    return rows[0] ?? null;
  };
