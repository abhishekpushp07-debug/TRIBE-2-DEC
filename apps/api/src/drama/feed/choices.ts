// VD-407, VD-422 (plan 07): what a viewer tells his feed: "not interested" in a drama or a channel, and the languages and genres
// he chose. One statement per tap under the natural key, so a repeat changes nothing, and what a guest said joins his account
// by being sent again after sign-in.
import { Controller, Delete, Get, Put, Query, Req, Res } from "@nestjs/common";
import { ChoicesInput, HideInput, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import type { Session } from "../../session";
import { Refused, input, pathId, signed } from "../catalogue/reply";
import { isId } from "../shared";
import { asMember } from "./member";

interface Target {
  readonly kind: "drama" | "channel";
  /** Where one stands that can be hidden. */
  readonly seen: string;
}
const DRAMA: Target = {
  kind: "drama",
  seen: "app.dramas where id = $2 and state = 'published' and not held",
};
const CHANNEL: Target = {
  kind: "channel",
  seen: "app.channels where id = $2 and state = 'active'",
};
/** A reason that comes later is kept; a repeat without one takes none away. */
const put = (seen: string) => `insert into app.hides as h (account_id, target_id, kind, reason)
  select $1, id, $3, $4 from ${seen}
  on conflict (account_id, target_id) do update set reason = coalesce(excluded.reason, h.reason)`;
const TAKE_BACK = "delete from app.hides where account_id = $1 and target_id = $2 and kind = $3";
const CLEAR = "delete from app.hides where account_id = $1";

const PAGE = 100;
/** What is not public any more has no name here. */
const LIST = `select h.target_id as id, h.kind, coalesce(d.title, c.name) as name, h.reason, h.created_at as at
  from app.hides h
  left join app.dramas d on h.kind = 'drama' and d.id = h.target_id and d.state = 'published' and not d.held
  left join app.channels c on h.kind = 'channel' and c.id = h.target_id and c.state = 'active'
  where h.account_id = $1 and ($2::uuid is null or h.target_id > $2) order by h.target_id limit ${PAGE + 1}`;

async function hide(req: Request, res: Response, { kind, seen }: Target): Promise<void> {
  await signed(res, async (me) => {
    const said = validate(HideInput, req.body ?? {});
    if (!said.ok) throw new Refused("VALIDATION_FAILED", { issues: said.issues });
    const values = [me.accountId, pathId(req), kind, said.value.reason ?? null];
    const { rowCount } = await asMember(me, (c) => c.query(put(seen), values));
    if (rowCount === 0) throw new Refused("NOT_FOUND");
    res.status(200).json({ hidden: true });
  });
}
async function takeBack(req: Request, res: Response, { kind }: Target): Promise<void> {
  await signed(res, async (me) => {
    await asMember(me, (c) => c.query(TAKE_BACK, [me.accountId, pathId(req), kind]));
    res.status(200).json({ hidden: false });
  });
}

@Controller("api/v1/me/hides")
export class HidesController {
  @Get()
  async list(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      if (after !== undefined && !isId(after)) throw new Refused("VALIDATION_FAILED");
      const values = [me.accountId, after ?? null];
      const { rows } = await asMember(me, (c) => c.query<{ id: string }>(LIST, values));
      const items = rows.slice(0, PAGE);
      res.status(200).json({ items, next: rows.length > PAGE ? items.at(-1)?.id : null });
    });
  }

  @Put("dramas/:id")
  async hideDrama(@Req() req: Request, @Res() res: Response): Promise<void> {
    await hide(req, res, DRAMA);
  }

  @Put("channels/:id")
  async hideChannel(@Req() req: Request, @Res() res: Response): Promise<void> {
    await hide(req, res, CHANNEL);
  }

  @Delete("dramas/:id")
  async showDrama(@Req() req: Request, @Res() res: Response): Promise<void> {
    await takeBack(req, res, DRAMA);
  }

  @Delete("channels/:id")
  async showChannel(@Req() req: Request, @Res() res: Response): Promise<void> {
    await takeBack(req, res, CHANNEL);
  }

  @Delete()
  async clear(@Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      await asMember(me, (c) => c.query(CLEAR, [me.accountId]));
      res.status(200).json({ hidden: false });
    });
  }
}

/** The newest tap stands, whichever phone brings it last. */
const CHOOSE = `insert into app.choices as c (account_id, languages, genres, chosen_at) values ($1, $2, $3, least($4::timestamptz, now()))
  on conflict (account_id) do update set (languages, genres, chosen_at) = (excluded.languages, excluded.genres, excluded.chosen_at)
  where excluded.chosen_at > c.chosen_at`;
const CHOSEN = "select languages, genres, chosen_at from app.choices where account_id = $1";
const NONE = { languages: [], genres: [], chosen_at: null };

async function standing(c: PoolClient, { accountId }: Session): Promise<object> {
  const { rows } = await c.query<{ chosen_at: Date }>(CHOSEN, [accountId]);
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
        await c.query(CHOOSE, [me.accountId, languages, genres, chosen_at]);
        return standing(c, me);
      });
      res.status(200).json(now);
    });
  }
}
