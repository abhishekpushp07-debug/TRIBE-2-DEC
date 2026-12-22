// VD-609.02 (plan 07): the first of the two taps that pick what the end card shows: the own dramas that everyone can see. The
// second tap is the edit of the drama itself (PATCH /api/v1/dramas/{id}); 0252 refuses what this list would not offer.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { studioDb, withActor } from "../../db";
import { Refused, pageAfter, pathId, signed } from "../catalogue/reply";
import { coverPlay } from "../playback/play";
import { mayStudio } from "./rights";

const PAGE = 30;
interface Offer {
  id: string;
  title: string;
  rating: string;
  package: string | null;
  manifest: unknown;
}
const OFFERS = `select n.id, n.title, n.rating, m.package, m.manifest
  from app.dramas n left join app.media_assets m on m.id = n.cover_id and m.state = 'ready'
  where n.channel_id = $1 and n.id <> $2 and n.state = 'published' and n.listed and not n.held and ($3::uuid is null or n.id < $3)
  order by n.id desc limit ${PAGE + 1}`;

const cardOf = ({ package: pack, manifest, ...offer }: Offer) => ({
  ...offer,
  cover: pack === null ? null : { manifest, play: coverPlay(offer.id, pack, offer.rating) },
});

async function offers(c: PoolClient, id: string, after: string | null): Promise<object> {
  const found = await c.query<{ channel_id: string; next_drama_id: string; revision: number }>(
    "select channel_id, next_drama_id, revision from app.dramas where id = $1",
    [id],
  );
  const [drama] = found.rows;
  if (!drama || !(await mayStudio(c, drama.channel_id, "edit"))) throw new Refused("NOT_FOUND");
  const { channel_id: channel, ...picked } = drama;
  const { rows } = await c.query<Offer>(OFFERS, [channel, id, after]);
  const dramas = rows.slice(0, PAGE).map(cardOf);
  return { ...picked, dramas, next: rows.length > PAGE ? dramas.at(-1)?.id : null };
}

@Controller("api/v1/studio/dramas/:id/next")
export class NextDramaController {
  @Get()
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const [id, after] = [pathId(req), pageAfter(req)];
      res.json(await withActor(studioDb(), me.ctx, (c) => offers(c, id, after)));
    });
  }
}
