// Who is asking, on paths that work for guests too, and what their sends are counted by.
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { systemClock } from "@tribe/policy";
import { db, withActor, withoutActor } from "../../db";
import { senderOf } from "../../session";
import { ticketText, tickets } from "../watch/ticket";
import { addressKey } from "./contact";

/** The guest behind the phone's viewer ticket, or null. */
export const guestOf = (req: Request): string | null =>
  tickets()?.guest(ticketText(req))?.viewer ?? null;

export interface Caller {
  viewer: string | undefined;
  /** What app.velocity() counts by. */
  keys: { viewer: string | undefined; address: string };
  key: unknown;
  /** One transaction as the member, or as nobody. */
  run: <T>(work: (c: PoolClient) => Promise<T>) => Promise<T>;
}
export async function callerOf(req: Request, res: Response): Promise<Caller> {
  const session = await senderOf(req, res);
  const viewer = session?.accountId ?? guestOf(req) ?? undefined;
  const day = systemClock.now().toISOString().slice(0, 10);
  return {
    viewer,
    keys: { viewer, address: addressKey(String(req.ip), day) },
    key: req.headers["idempotency-key"],
    run: (work) =>
      session === null ? withoutActor(db(), work) : withActor(db(), session.ctx, work),
  };
}
