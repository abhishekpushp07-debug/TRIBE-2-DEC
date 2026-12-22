// The door of every Studio read: a live session, one channel, and the Studio's own connections (VD-601.11).
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { Refused, signed } from "../catalogue/reply";
import { isId } from "../shared";

/** The channel the caller chose; null is the caller's own. */
function chosen({ query: { channel } }: Request): string | null {
  if (channel === undefined || isId(channel)) return channel ?? null;
  throw new Refused("VALIDATION_FAILED", { issues: [{ path: "channel", code: "invalid" }] });
}

/** Sends what `read` finds in the chosen channel. It gives null when the caller may not read there. */
export async function studio(
  req: Request,
  res: Response,
  read: (c: PoolClient, channel: string | null) => Promise<object | null>,
): Promise<void> {
  await signed(res, async (me) => {
    const channel = chosen(req);
    const found = await withActor(db(), me.ctx, (c) => read(c, channel));
    if (found === null) throw new Refused(channel === null ? "CHANNEL_REQUIRED" : "NOT_FOUND");
    res.json(found);
  });
}
