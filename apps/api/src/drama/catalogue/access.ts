// VD-117 (plan 07): what the caller may play. app.drama_access (0020) is the one judge; this only groups its words.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db, withActor } from "../../db";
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

@Controller("api/v1/dramas/:id/access")
export class AccessController {
  @Get()
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const id = pathId(req);
      const words = await withActor(db(), me.ctx, async (c) => {
        const open = await c.query(
          "select from app.dramas where id = $1 and state = 'published' and not held",
          [id],
        );
        if (open.rowCount !== 1) throw new Refused("NOT_FOUND");
        const rule = "select number, access from app.drama_access($1) order by number";
        return c.query<Word>(rule, [id]);
      });
      res.json({ ranges: ranges(words.rows) });
    });
  }
}
