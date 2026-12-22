// VD-809.05 (plan 07): does the next episode start by itself? The answer belongs to the account, so all its phones play alike.
import { Controller, Get, Put, Req, Res } from "@nestjs/common";
import { PlayerInput } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { input, signed } from "../catalogue/reply";

/** The newest tap stands, and a phone with a fast clock holds no later one up. */
const CHOOSE = `insert into app.player_choices as c (account_id, autoplay, chosen_at)
  values ((select app.me()), $1, least($2::timestamptz, now()))
  on conflict (account_id) do update set autoplay = excluded.autoplay, chosen_at = excluded.chosen_at
  where excluded.chosen_at > c.chosen_at`;
const CHOSEN =
  "select autoplay, chosen_at from app.player_choices where account_id = (select app.me())";
const UNSAID = { autoplay: true, chosen_at: null };

async function standing(c: PoolClient): Promise<object> {
  const { rows } = await c.query<{ chosen_at: Date }>(CHOSEN, []);
  return rows[0] ?? UNSAID;
}

@Controller("api/v1/me/player")
export class PlayerChoiceController {
  @Get()
  read(@Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      res.status(200).json(await withActor(db(), me.ctx, standing));
    });
  }

  @Put()
  choose(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const { autoplay, chosen_at } = input(PlayerInput, req);
      const now = await withActor(db(), me.ctx, async (c) => {
        await c.query(CHOOSE, [autoplay, chosen_at]);
        return standing(c);
      });
      res.status(200).json(now);
    });
  }
}
