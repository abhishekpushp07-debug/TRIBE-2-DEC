// VD-422 (plan 07): the languages and genres a viewer chose. The phone asks once, keeps them for a guest, and sends them here
// after sign-in; the newest tap stands whichever phone brings it last.
import { Controller, Get, Put, Req, Res } from "@nestjs/common";
import { ChoicesInput } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import type { Session } from "../../session";
import { input, signed } from "../catalogue/reply";
import { asMember } from "./member";

const PUT = `insert into app.choices as c (account_id, languages, genres, chosen_at) values ($1, $2, $3, least($4::timestamptz, now()))
  on conflict (account_id) do update set (languages, genres, chosen_at) = (excluded.languages, excluded.genres, excluded.chosen_at)
  where excluded.chosen_at > c.chosen_at`;
const READ = "select languages, genres, chosen_at from app.choices where account_id = $1";
const NONE = { languages: [], genres: [], chosen_at: null };

async function standing(c: PoolClient, { accountId }: Session): Promise<object> {
  const { rows } = await c.query<{ chosen_at: Date }>(READ, [accountId]);
  return rows[0] ?? NONE;
}

@Controller("api/v1/me/choices")
export class ChoicesController {
  @Get()
  async read(@Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      res.status(200).json(await asMember(me, (c) => standing(c, me)));
    });
  }

  @Put()
  async choose(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const { languages, genres, chosen_at } = input(ChoicesInput, req);
      const now = await asMember(me, async (c) => {
        await c.query(PUT, [me.accountId, languages, genres, chosen_at]);
        return standing(c, me);
      });
      res.status(200).json(now);
    });
  }
}
