// The caller's own rows as one plain list: the statement takes the account as $1.
import type { Response } from "express";
import { db, withActor } from "../../db";
import { caller } from "./input";

/** Whether something is newer than my last look at the inbox; the statement takes the account as $1. */
export const FRESH = (at: string): string =>
  `coalesce(${at} > (select seen_at from app.inbox_seen where account_id = $1), true)`;

export async function myItems(res: Response, sql: string): Promise<void> {
  const session = caller(res);
  if (!session) return;
  const read = await withActor(db(), session.ctx, (c) => c.query(sql, [session.accountId]));
  res.status(200).json({ items: read.rows });
}
