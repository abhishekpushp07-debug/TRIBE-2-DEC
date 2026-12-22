// Who is asking, on paths that work for guests too, and what their sends are counted by.
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { systemClock } from "@tribe/policy";
import { db, withActor, withoutActor } from "../../db";
import { type Session, sessions } from "../../session";
import { sessionOf } from "../shared";
import { addressKey } from "./contact";

const identify = sessions(() => db());

/** Public answers skip identity (main.ts); a report asks for it here. An ended session simply counts as signed out. */
async function sessionHere(req: Request, res: Response): Promise<Session | null> {
  await new Promise<void>((ok, no) => {
    identify(req, res, (error?: unknown) => {
      if (error === undefined) ok();
      else no(error instanceof Error ? error : new Error("identity lookup failed"));
    });
  });
  return sessionOf(res);
}

/** The guest behind a viewer ticket. The play lane's ticket check takes this place at the merge; until then none is known. */
export const guestOf = (_req: Request): string | null => null;

export interface Caller {
  viewer: string | undefined;
  /** What app.velocity() counts by. */
  keys: { viewer: string | undefined; address: string };
  key: unknown;
  /** One transaction as the member, or as nobody. */
  run: <T>(work: (c: PoolClient) => Promise<T>) => Promise<T>;
}
export async function callerOf(req: Request, res: Response): Promise<Caller> {
  const session = await sessionHere(req, res);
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
