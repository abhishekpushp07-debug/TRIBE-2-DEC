// The staff login (VD-721): name, password and a code from an authenticator app. A wrong name, a wrong password, a wrong
// code and a locked name give the same answer after the same work.
import { randomBytes } from "node:crypto";
import { systemClock } from "@tribe/policy";
import { db } from "../../db";
import { log } from "../../log";
import { tokenHash } from "../../session";
import { unseal } from "./contact";
import { fits } from "./password";
import { stepOf } from "./totp";

interface Door {
  account_id: string;
  password_hash: string;
  totp: Buffer;
}
interface Login {
  name: string;
  password: string;
  code: string;
}
const newToken = (): string => randomBytes(32).toString("base64url");

const stepNow = (door: Door, code: string): number | null =>
  stepOf(Buffer.from(unseal(door.totp, door.account_id), "hex"), code, systemClock.now());

/** The token of a new staff session, or null. */
export async function login({ name, password, code }: Login): Promise<string | null> {
  const { rows } = await db().query<Door>("select * from app.staff_door($1)", [name]);
  const [door] = rows;
  const known = await fits(password, door?.password_hash ?? null);
  if (door === undefined) return null;
  const step = known ? stepNow(door, code) : null;
  const token = newToken();
  const args = [door.account_id, step !== null, step ?? 0, tokenHash(token)];
  const sql = "select app.staff_try($1, $2, $3, $4) as result";
  const end = (await db().query<{ result: string }>(sql, args)).rows.map((r) => r.result);
  // The admins' alert: the watch on the logs rings on this line.
  if (end.includes("locked")) log("staff_locked", { member: door.account_id });
  return end.includes("in") ? token : null;
}
/** A one-time invitation and the hash that is stored of it. */
export function invitation(): [invite: string, hash: Buffer] {
  const invite = newToken();
  return [invite, tokenHash(invite)];
}
