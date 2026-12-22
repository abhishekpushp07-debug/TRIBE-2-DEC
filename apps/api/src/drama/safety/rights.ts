// The creator's side of rights (VD-709, VD-712): the declaration a release waits for, and the answer to a claim.
import { Controller, Get, Param, Post, Put, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { CounterInput, RightsInput } from "@tribe/validators";
import { sendProblem } from "../../problem";
import { canSeal, seal } from "./contact";
import { idAndBody, idParam } from "./kit";
import { asMember, oneRow } from "./staff";
import { newReceipt } from "./ticket";

const COLUMNS = `picture, story, music, proof, real_person as "realPerson", person_consent as "personConsent", declared_at as "declaredAt"`;
const READ = `select ${COLUMNS} from app.drama_rights where drama_id = $1`;
/** $2 to $7: picture, story, music, the licence or null, a real person made by AI, and that person's consent. */
export const WRITE = `insert into app.drama_rights as r (drama_id, owner_id, picture, story, music, proof, real_person, person_consent)
    select d.id, d.owner_id, $2, $3, $4, $5, $6, $7 from app.dramas d where d.id = $1 and d.owner_id = app.me()
  on conflict (drama_id) do update set picture = excluded.picture, story = excluded.story, music = excluded.music, proof = excluded.proof,
    real_person = excluded.real_person, person_consent = excluded.person_consent, declared_at = now()
  returning ${COLUMNS}`;

@Controller("api/v1")
export class RightsController {
  @Get("dramas/:id/rights") async read(
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    if (idParam(id, res)) await asMember(res, oneRow(READ, [id]));
  }

  @Put("dramas/:id/rights") async declare(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const given = idAndBody(RightsInput, req, res);
    if (given === null) return;
    const { picture, story, music, proof = null, realPerson, personConsent } = given.input;
    const args = [given.id, picture, story, music, proof, realPerson, personConsent];
    await asMember(res, oneRow(WRITE, args));
  }

  @Post("me/notices/:id/counter") async counter(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const given = idAndBody(CounterInput, req, res);
    if (given === null) return;
    if (!canSeal()) {
      sendProblem(res, "INTAKE_UNAVAILABLE");
      return;
    }
    const [contact, receipt] = [JSON.stringify(given.input.contact), newReceipt()];
    const boxes = [seal(contact, given.id), seal(contact, receipt)];
    const sql = "select app.claim_counter($1, $2, $3, $4, $5) as id";
    await asMember(res, oneRow(sql, [given.id, given.input.text, ...boxes, receipt]), 201);
  }
}
