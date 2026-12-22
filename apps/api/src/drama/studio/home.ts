// VD-601: the Studio's first page: every drama of the channel with its state and the one thing its creator can do next.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { StudioQuery } from "@tribe/validators";
import { lastFinishedDay } from "./card";
import { studio } from "./door";
import { HOME } from "./home-sql";
import { type Shut, type Standing, reasonOf } from "./reasons";

interface Line extends Shut {
  id: string;
  title: string;
  /** Its state as its creator reads it. The facts of `Shut` are there only for one that is not live. */
  stands: string;
}
interface Home extends Standing {
  channel: string | null;
  card: object;
  dramas: Line[];
}

/** One statement, however many dramas and episodes the channel has. */
async function readHome(c: PoolClient, { channel }: StudioQuery): Promise<object | null> {
  const { rows } = await c.query<Home>(HOME, [channel ?? null, lastFinishedDay()]);
  const [home] = rows;
  if (home?.channel == null) return null;
  const dramas = home.dramas.map((d) => ({
    id: d.id,
    title: d.title,
    state: d.stands,
    reason: d.stands === "live" ? null : reasonOf(d, home),
  }));
  return { channel: home.channel, card: home.card, dramas };
}

@Controller("api/v1/me/studio")
export class StudioHomeController {
  @Get("home")
  home(@Req() req: Request, @Res() res: Response): Promise<void> {
    return studio(req, res, { query: StudioQuery, read: readHome });
  }
}
