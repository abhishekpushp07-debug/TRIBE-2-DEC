// The same person on another phone: the token of a second session of one account.
import { createHash, randomBytes } from "node:crypto";
import type pg from "pg";

export async function secondSession(admin: pg.Client, account: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await admin.query(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, shared, expires_at)
     select account_id, generation, $2, sha256($2), false, expires_at from app.sessions where account_id = $1 limit 1`,
    [account, createHash("sha256").update(token).digest()],
  );
  return token;
}
