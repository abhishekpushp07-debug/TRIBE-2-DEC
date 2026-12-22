// The operator's one command that makes the first two admins (VD-721). Each gets an invitation that only their own account
// can use; no route of the API can do this, and it is refused as soon as there is any staff.
import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";

const invitation = (): string => randomBytes(32).toString("base64url");
const hashOf = (text: string): Buffer => createHash("sha256").update(text).digest();

export async function firstAdmins(
  pool: Pool,
  [a, aName, b, bName]: string[],
): Promise<Record<string, string>> {
  const [one, two] = [invitation(), invitation()];
  const sql = "select app.first_admins($1, $2, $3, $4, $5, $6)";
  await pool.query(sql, [a, aName, hashOf(one), b, bName, hashOf(two)]);
  return { [String(aName)]: one, [String(bName)]: two };
}
