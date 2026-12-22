// VD-117 (plan 07): what the caller may play. app.drama_access (0020) is the one judge; this only groups its words.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { type ActorContext, db, withActor } from "../../db";
import { readGrants } from "../playback/grants";
import { awaited, opening } from "./access-wait";
import { Refused, pathId, signed } from "./reply";

interface Word {
  number: number;
  access: "free" | "granted" | "locked";
}
interface Range {
  from: number;
  to: number;
  access: Word["access"];
}

/** Neighbours with the same word become one range. */
function ranges(words: readonly Word[]): Range[] {
  const out: Range[] = [];
  for (const { number, access } of words) {
    const last = out.at(-1);
    if (last?.access === access) last.to = number;
    else out.push({ from: number, to: number, access });
  }
  return out;
}

const OPEN = "select from app.dramas where id = $1 and state = 'published' and not held";
const WORDS = "select number, access from app.drama_access($1) order by number";
const LOCKED = `select from app.episodes e
  where e.drama_id = $1 and e.number = $2 and app.episode_access(e.id) = 'locked'`;
const isLocked = (me: ActorContext, episode: readonly [string, number]): Promise<boolean> =>
  readGrants(() =>
    withActor(db(), me, async (c) => (await c.query(LOCKED, [...episode])).rowCount === 1),
  );

@Controller("api/v1/dramas/:id/access")
export class AccessController {
  @Get()
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const id = pathId(req);
      const number = awaited(req);
      // A call that waits holds no connection between two looks.
      if (number !== null) await opening(res, () => isLocked(me.ctx, [id, number]));
      const { rows } = await readGrants(() =>
        withActor(db(), me.ctx, async (c) => {
          const open = await c.query(OPEN, [id]);
          if (open.rowCount !== 1) throw new Refused("NOT_FOUND");
          return c.query<Word>(WORDS, [id]);
        }),
      );
      res.json({ ranges: ranges(rows) });
    });
  }
}
