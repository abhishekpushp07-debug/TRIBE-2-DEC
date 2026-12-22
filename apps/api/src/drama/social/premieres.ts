// VD-524: a premiere's one shared answer. The start is the episode's plan; a phone counts down by the edge's Date and Age
// headers, so nobody has to ask whether it has begun. No socket, no way to the video.
import { Controller, Delete, Get, Param, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withActor } from "../../db";
import { isId } from "../shared";
import { publicJson } from "./edge";
import { caller, reply, written } from "./input";

const PREMIERE = `select episode_id, drama_id, title, number, starts_at, started, comments_open, now() as server_time
  from app.premiere($1)`;
const ANNOUNCE =
  "insert into app.premieres (episode_id, owner_id) values ($1, $2) on conflict (episode_id) do nothing";
const TAKE_BACK = "delete from app.premieres where episode_id = $1 and owner_id = $2";

@Controller("api/v1")
export class PremieresController {
  @Get("public/premieres/:id")
  premiere(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return publicJson(res, { phone: 1, edge: 2 }, async () => {
      if (!isId(id)) return null;
      const { rows } = await db().query<{ episode_id: string }>(PREMIERE, [id]);
      return rows[0] ?? null;
    });
  }

  @Put("creator/episodes/:id/premiere")
  announce(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return change(res, id, true);
  }
  @Delete("creator/episodes/:id/premiere")
  takeBack(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return change(res, id, false);
  }
}
async function change(res: Response, id: string, on: boolean): Promise<void> {
  const session = caller(res, id);
  if (!session) return;
  const done = await written(res, () =>
    withActor(db(), session.ctx, (c) =>
      c.query(on ? ANNOUNCE : TAKE_BACK, [id, session.accountId]),
    ),
  );
  if (done) reply(res, { on });
}
