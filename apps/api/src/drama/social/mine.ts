// The caller's own rows as one plain list: the statement takes the account as $1.
import type { Response } from "express";
import { db, withActor } from "../../db";
import { caller } from "./input";

export async function myItems(res: Response, sql: string): Promise<void> {
  const session = caller(res);
  if (!session) return;
  const read = await withActor(db(), session.ctx, (c) => c.query(sql, [session.accountId]));
  res.status(200).json({ items: read.rows });
}
