// The invited person's own step (VD-721): a password and an authenticator secret, from their own session in the app.
import { randomBytes } from "node:crypto";
import { tokenHash } from "../../session";
import { seal } from "./contact";
import { hashOf } from "./password";
import type { Work } from "./staff";
import { otpauth } from "./totp";

/** Uses an invitation: stores the password and a new authenticator secret, sealed, and shows the secret this once. */
export const enrol =
  ({ invite, password }: { invite: string; password: string }): Work =>
  async (c) => {
    const secret = randomBytes(20);
    const [me] = (await c.query<{ id: string }>("select app.me() as id")).rows;
    const sealed = seal(secret.toString("hex"), String(me?.id));
    const args = [tokenHash(invite), await hashOf(password), sealed];
    const sql = "select app.staff_enrol($1, $2, $3) as name";
    const [made] = (await c.query<{ name: string }>(sql, args)).rows;
    return made === undefined ? null : { name: made.name, otpauth: otpauth(made.name, secret) };
  };
