// The data file itself (VD-720): read once per download from the database, never by an address that could be passed on.
import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { signedIn } from "../shared";
import { answering, idParam } from "./kit";

@Controller("api/v1/me/exports/:id/file")
export class ExportFileController {
  @Get() async file(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = signedIn(res);
    if (session === null || !idParam(id, res)) return;
    await answering(res, async () => {
      const { rows } = await withActor(db(), session.ctx, (c) =>
        c.query<{ file: Buffer | null }>("select app.export_take($1) as file", [id]),
      );
      const file = rows[0]?.file ?? null;
      if (file === null) {
        sendProblem(res, "NOT_FOUND");
        return;
      }
      res.set("cache-control", "no-store");
      res.set("content-disposition", 'attachment; filename="my-data.zip"');
      res.status(200).type("application/zip").send(file);
    });
  }
}
