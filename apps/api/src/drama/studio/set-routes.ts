// The routes of a set of films: the drafts that they become, and what is said once for all of them.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { EpisodeSetInput, SetForm } from "@tribe/validators";
import { db, withActor } from "../../db";
import { pathId, perform, signed } from "../catalogue/reply";
import { rowsOf } from "./bulk-kit";
import { madeSet, makeSet } from "./set";
import { lastForm, saveForm, savedForm } from "./set-form";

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

  @Post("dramas/:id/set/form")
  saveForm(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, form] = [pathId(req), rowsOf(SetForm, req)];
      return perform(req, res, {
        me,
        operation: "episodes.form",
        body: { id, ...form },
        effect: async (c) => {
          await saveForm(c, id, form);
          return { status: 200, ref: { id } };
        },
        render: (c) => savedForm(c, id, form),
      });
    });
  }

  @Get("me/studio/form")
  lastForm(@Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      res.json(await withActor(db(), me.ctx, lastForm));
    });
  }
}
