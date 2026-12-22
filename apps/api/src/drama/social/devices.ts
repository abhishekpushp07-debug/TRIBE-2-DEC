// VD-520: the phones that get my alerts. The push address is sealed before it reaches the database and no answer holds it.
import { createHash } from "node:crypto";
import { Body, Controller, Delete, Param, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { loadConfig, sealAddress } from "@tribe/policy";
import { DeviceInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { caller, reply, sentBody, written } from "./input";

const KEEP = "select app.keep_device((select app.me()), $1, $2, $3, $4, $5) as id";

@Controller("api/v1/me/devices")
export class DevicesController {
  @Put()
  async keep(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, DeviceInput, body);
    if (!sent) return;
    const kept = sealAddress(loadConfig("api").PUSH_TOKEN_KEYS, sent.token);
    if (kept === null) {
      sendProblem(res, "PUSH_UNAVAILABLE");
      return;
    }
    const hash = createHash("sha256").update(sent.token).digest();
    const values = [session.sessionId, hash, kept.sealed, kept.key_id, sent.zone];
    const made = await written(res, () =>
      withActor(db(), session.ctx, (c) => c.query<{ id: string }>(KEEP, values)),
    );
    if (made) reply(res, made.rows[0]);
  }

  @Delete(":id")
  async forget(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const values = [id, session.accountId];
    await withActor(db(), session.ctx, (c) =>
      c.query("delete from app.devices where id = $1 and account_id = $2", values),
    );
    reply(res, { on: false });
  }
}
