// VD-303, VD-305, VD-321: one signed pass per drama for whoever may play its locked episodes. The pass itself is never stored.
// Without a grant the last one ends within 90 minutes.
import { randomBytes } from "node:crypto";
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { answer, Refusal } from "../watch/answer";
import { caller, tickets } from "../watch/ticket";
import { type Ask, granted } from "./access";
import { downloadOf } from "./downloads";
import { FINISH, isRunning, makePasses, renewPasses, signer } from "./play";

const LIFE = 75 * 60;
const DOWNLOAD = 7 * 86_400;

const startOf = (value: unknown) =>
  typeof value === "string" && /^\d{1,3}$/u.test(value) ? Number(value) : 0;
function edge(): NonNullable<ReturnType<typeof signer>> {
  const sign = signer();
  if (!sign) throw new Refusal("PLAYBACK_UNAVAILABLE", 30);
  return sign;
}
const SEAL = "pass";

@Controller("api/v1/dramas")
export class PassController {
  @Post(":id/pass")
  pass(@Req() req: Request, @Res() res: Response): Promise<void> {
    return answer(res, async () => {
      const who = caller(req, res);
      const sign = edge();
      const instead = downloadOf(req.query);
      const ask: Ask = {
        drama: String(req.params.id),
        number: randomBytes(8).toString("hex"),
        life: instead === null ? LIFE : DOWNLOAD,
        instead,
      };
      const { open, mark } = await granted(who, ask);
      const finish = instead === null ? FINISH : 0;
      const made = makePasses(sign, open, { ...ask, finish, from: startOf(req.query.from) });
      // A download is not renewed on trust: the phone asks again when it is online.
      const renew = instead === null ? (tickets()?.seal(SEAL, made.running) ?? null) : null;
      return { ...made.answer, renew, mark };
    });
  }

  /**
   * For the time the database is away: a running pass is renewed from its own signature alone, with the same number. No session
   * is read, so the caller sends none. It never reaches past 90 minutes after the last real check, so it needs no other guard.
   */
  @Post(":id/pass/renew")
  renew(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return answer(res, () => {
      const text = body instanceof Object && "renew" in body ? body.renew : "";
      const running = tickets()?.unseal(SEAL, text);
      if (!isRunning(running) || running.drama !== req.params.id)
        throw new Refusal("TICKET_INVALID");
      const passes = renewPasses(edge(), running);
      if (!passes) throw new Refusal("PLAYBACK_UNAVAILABLE", 30);
      return Promise.resolve({ passes });
    });
  }
}
