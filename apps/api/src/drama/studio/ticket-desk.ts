// VD-624.08: the desk of our staff. What is due first stands first; whoever takes a ticket answers it; each look is written down.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import { TicketAnswerInput, TicketClaimInput } from "@tribe/validators";
import type { Request, Response } from "express";
import { idAndBody, idParam } from "../safety/kit";
import { allRows, asStaff, oneRow } from "../safety/staff";
import { configuredStore } from "../uploads/flow";
import { type Clean, shown } from "../uploads/ticket-files";

/** The page of the last 30 days, with the days it stands for. */
const TIMES = `select now() - interval '30 days' as "from", now() as "to", (select json_agg(t) from app.ticket_times() t) as lines`;

@Controller("api/v1/staff/tickets")
export class TicketDeskController {
  readonly #store = configuredStore();

  @Get() async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listTickets", allRows("select * from app.ticket_desk()"));
  }

  @Get("times") async times(@Res() res: Response): Promise<void> {
    await asStaff(res, "getTicketTimes", oneRow(TIMES, []));
  }

  @Get(":id") async read(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asStaff(res, "readTicket", oneRow("select * from app.ticket_read($1)", [id]));
  }

  @Post(":id/claim") async claim(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(TicketClaimInput, req, res);
    if (given === null) return;
    const args = [given.id, given.input.version];
    await asStaff(res, "claimTicket", oneRow("select app.ticket_claim($1, $2) as version", args));
  }

  @Post(":id/answer") async answer(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(TicketAnswerInput, req, res);
    if (given === null) return;
    const { version, language, text } = given.input;
    const sql = "select app.ticket_answer($1, $2, $3, $4) as version";
    await asStaff(res, "answerTicket", oneRow(sql, [given.id, version, language, text]));
  }

  /** A picture or a clip of the creator, for whoever has taken the ticket (VD-624.07). */
  @Get(":id/files/:file")
  async see(
    @Param("id") id: string,
    @Param("file") file: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!idParam(id, res) || !idParam(file, res)) return;
    await asStaff(res, "seeTicketFile", async (c) => {
      const sql = "select key, type from app.ticket_file_see($1, $2)";
      const { rows } = await c.query<Clean>(sql, [id, file]);
      return rows[0] === undefined ? null : shown(this.#store, rows[0]);
    });
  }
}
