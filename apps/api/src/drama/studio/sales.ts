// VD-622.07, VD-622.08: the real sales of a channel, for its owner alone.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { pathId, signed } from "../catalogue/reply";
import { ownerOf } from "./earnings";
import { statementOf } from "./sales-file";

/** The supplier's report of this channel. Nobody can buy yet, so there is none and the page says that it is not open. The stand-in
 * supplier of VD-619.08, and later the real one, answers here. */
const reportOf = (): string | null => null;

async function sales(c: PoolClient, channel: string) {
  await ownerOf(c, channel);
  const report = reportOf();
  if (report === null) return { state: "not_open", statement: null };
  const { rows } = await c.query<{ id: string }>(
    "select id from app.dramas where channel_id = $1",
    [channel],
  );
  return { state: "open", statement: statementOf(report, new Set(rows.map((row) => row.id))) };
}
@Controller("api/v1/me/studio/channels")
export class SalesController {
  @Get(":id/sales")
  async show(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const channel = pathId(req);
      res.status(200).json(await withActor(db(), me.ctx, (c) => sales(c, channel)));
    });
  }
}
