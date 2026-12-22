// The routes of a set of films: the drafts that they become.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { EpisodeSetInput } from "@tribe/validators";
import { pathId, perform, signed } from "../catalogue/reply";
import { rowsOf } from "./bulk-kit";
import { madeSet, makeSet } from "./set";

@Controller("api/v1")
export class SetController {
  @Post("dramas/:id/set")
  makeSet(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, { files }] = [pathId(req), rowsOf(EpisodeSetInput, req)];
      return perform(req, res, {
        me,
        operation: "episodes.set",
        body: { id, files },
        effect: async (c) => {
          await makeSet(c, id, files);
          return { status: 201, ref: { id } };
        },
        render: (c) => madeSet(c, id, files),
      });
    });
  }
}
