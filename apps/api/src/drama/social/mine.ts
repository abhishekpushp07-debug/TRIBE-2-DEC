// The caller's own rows as one plain list: the statement takes the account as $1.
import type { Response } from "express";
import type { QueryResultRow } from "pg";
import { db, withActor } from "../../db";
import { caller } from "./input";

/** What the statement finds, or null after the refusal has been sent. */
export async function myRows<T extends QueryResultRow>(
  res: Response,
  sql: string,
): Promise<T[] | null> {
  const session = caller(res);
  if (!session) return null;
  const read = await withActor(db(), session.ctx, (c) => c.query<T>(sql, [session.accountId]));
  return read.rows;
}
export async function myItems(res: Response, sql: string): Promise<void> {
  const items = await myRows(res, sql);
  if (items) res.status(200).json({ items });
}
