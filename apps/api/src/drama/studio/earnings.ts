// VD-622: the pages of earnings. They answer the owner of the channel alone.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { EarningsQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { Refused, pathId, signed } from "../catalogue/reply";
import { SHARE, previewOf } from "./preview";
import { mayStudio } from "./rights";

/** A member without this right hears that he may not; to anyone else the drama or channel is unknown. */
export async function ownerOf(c: PoolClient, channel: string): Promise<void> {
  if (await mayStudio(c, channel, "earnings")) return;
  throw new Refused((await mayStudio(c, channel, "read")) ? "FORBIDDEN" : "NOT_FOUND");
}

/** At least so many different people tapped a lock or asked to be told: the most of any one day and way, because the day numbers
 * cannot say who came twice. The wall of VD-612.06 knows each person once and takes the place of this query. */
const INTEREST = `select coalesce(max(viewers), 0)::float8 as people, app.counted_to() as counted_to
  from app.day_counts where drama_id = $1 and kind in ('wall_tapped', 'tell_me') and key = ''`;
interface Asked {
  readonly price?: number | undefined;
  readonly share?: number | undefined;
}
async function earnings(c: PoolClient, drama: string, { price, share }: Asked) {
  const { rows: found } = await c.query<{ channel_id: string }>(
    "select channel_id from app.dramas where id = $1",
    [drama],
  );
  if (!found[0]) throw new Refused("NOT_FOUND");
  await ownerOf(c, found[0].channel_id);
  const { rows } = await c.query<{ people: number; counted_to: Date }>(INTEREST, [drama]);
  const { people = 0, counted_to } = rows[0] ?? {};
  // The wished price of the sell plan and its day stand here once VD-619.01 is joined; until then a price is only tried out.
  const wished = price === undefined ? null : { rupees: price, since: null };
  const stated = share === undefined ? SHARE : { percent: share, source: "asked", since: null };
  return {
    label: "preview_not_money_owed",
    counted_to,
    price: wished,
    share: stated,
    ...previewOf(people, wished?.rupees ?? null, stated.percent),
  };
}
@Controller("api/v1/me/studio/dramas")
export class EarningsController {
  @Get(":id/earnings")
  async show(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const drama = pathId(req);
      const asked = validate(EarningsQuery, req.query);
      if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
      res.status(200).json(await withActor(db(), me.ctx, (c) => earnings(c, drama, asked.value)));
    });
  }
}
