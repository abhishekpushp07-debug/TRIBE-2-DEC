// The routes of the Studio's bulk commands. Each is one receipt and one transaction: sent again under its key it changes nothing.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { DramasSave, EpisodesSave } from "@tribe/validators";
import { pathId, perform, signed } from "../catalogue/reply";
import { saveDramas, savedDramas } from "./bulk-dramas";
import { rowsOf } from "./bulk-kit";
import { save, saved } from "./save";
import { undo, undone } from "./undo";

@Controller("api/v1")
export class BulkController {
  @Post("dramas/:id/episodes/save")
  save(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, { episodes }] = [pathId(req), rowsOf(EpisodesSave, req)];
      return perform(req, res, {
        me,
        operation: "episodes.save",
        body: { id, episodes },
        effect: async (c) => ({ status: 200, ref: await save(c, id, episodes) }),
        render: (c, ref) => saved(c, [id, episodes], ref.id),
      });
    });
  }

  @Post("dramas/save")
  saveDramas(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const body = rowsOf(DramasSave, req);
      return perform(req, res, {
        me,
        operation: "dramas.save",
        body,
        effect: async (c) => ({ status: 200, ref: await saveDramas(c, body) }),
        render: (c, ref) => savedDramas(c, body.ids, ref.id),
      });
    });
  }

  @Post("me/studio/edits/:id/undo")
  undo(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const id = pathId(req);
      return perform(req, res, {
        me,
        operation: "studio.undo",
        body: { id },
        effect: async (c) => {
          await undo(c, id);
          return { status: 200, ref: { id } };
        },
        render: (c) => undone(c, id),
      });
    });
  }
}
