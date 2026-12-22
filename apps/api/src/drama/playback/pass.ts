// VD-303, VD-305, VD-321: one signed pass per drama for whoever may play its locked episodes. The access check and the note of
// the pass's number are one statement; the pass itself is never stored. Without a grant the last pass ends within 90 minutes.
import { randomBytes } from "node:crypto";
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { ErrorCode } from "@tribe/policy";
import { isId } from "../shared";
import { answer, Refusal } from "../watch/answer";
import { callAs, caller, type Caller, tickets } from "../watch/ticket";
import { FINISH, HARD, isRunning, makePasses, type Open, renewPasses, signer } from "./play";

const LIFE = 75 * 60;
const DOWNLOAD = 7 * 86_400;

/** Why nothing is open, or one open episode. A drama that left says why, as its public page does. */
type Row = { refusal: ErrorCode; reason: string | null } | ({ refusal: null } & Open);
/** app.give_pass (0181) holds the rules: who may play what, and until when. */
const GIVE = "select * from app.give_pass($1, $2, $3, $4, $5, $6, $7, $8, $9)";

interface Ask {
  drama: string;
  number: string;
  life: number;
}
function openOf(row: Row): Open {
  if (row.refusal === null) return row;
  throw new Refusal(row.refusal, 0, row.reason === null ? {} : { reason: row.reason });
}
async function give(who: Caller, { drama, number, life }: Ask): Promise<Open[]> {
  const longest = Math.max(life, HARD); // how far a renewal can reach
  const values = [who.grown, isId(drama) ? drama : null, number, longest, FINISH];
  return (await callAs<Row>(who, GIVE, values)).map(openOf);
}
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
      const download = req.query.download === "1";
      const ask: Ask = {
        drama: String(req.params.id),
        number: randomBytes(8).toString("hex"),
        life: download ? DOWNLOAD : LIFE,
      };
      const open = await give(who, ask);
      const finish = download ? 0 : FINISH;
      const made = makePasses(sign, open, { ...ask, finish, from: startOf(req.query.from) });
      // A download is not renewed on trust: the phone asks again when it is online.
      const renew = download ? null : (tickets()?.seal(SEAL, made.running) ?? null);
      return { ...made.answer, renew };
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
