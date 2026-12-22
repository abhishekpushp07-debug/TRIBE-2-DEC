// The door of every Studio read: a live session, one channel, and the Studio's own connections (VD-601.11).
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { validate } from "@tribe/validators";
import { studioDb, withActor } from "../../db";
import { Refused, signed } from "../catalogue/reply";

interface Read<T> {
  query: Parameters<typeof validate<T>>[0];
  /** What is sent, or null when the caller may not read in this channel. */
  read: (c: PoolClient, asked: T) => Promise<object | null>;
}

export async function studio<T extends { channel?: string | undefined }>(
  req: Request,
  res: Response,
  { query, read }: Read<T>,
): Promise<void> {
  await signed(res, async (me) => {
    const asked = validate(query, req.query);
    if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
    const { value } = asked;
    const found = await withActor(studioDb(), me.ctx, (c) => read(c, value));
    if (found) res.json(found);
    else throw new Refused(value.channel === undefined ? "CHANNEL_REQUIRED" : "NOT_FOUND");
  });
}
