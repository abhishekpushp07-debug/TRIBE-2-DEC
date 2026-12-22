// Who is asking, on paths that work for guests too.
import type { Request, Response } from "express";
import { db } from "../../db";
import { type Session, sessions } from "../../session";
import { sessionOf } from "../shared";

const identify = sessions(() => db());

/** Public answers skip identity (main.ts); a report asks for it here. An ended session simply counts as signed out. */
export async function sessionHere(req: Request, res: Response): Promise<Session | null> {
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
