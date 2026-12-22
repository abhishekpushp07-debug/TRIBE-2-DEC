// VD-624.06: a creator who finds no answer asks our staff, and reads the state, the due time and the answer here.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import { guideOf } from "@tribe/policy";
import { TicketLineInput, TicketOpenInput } from "@tribe/validators";
import type { Request, Response } from "express";
import { db, withActor } from "../../db";
import { Refused, input, pathId, perform, signed } from "../catalogue/reply";
import { isId } from "../shared";
import { readTicket, ticketsOf } from "./ticket-rows";

/** The channel the caller works in: it is part of the call, never guessed. */
function channelOf({ query }: Request): string {
  if (isId(query.channel)) return query.channel;
  throw new Refused("VALIDATION_FAILED", { issues: [{ path: "channel", code: "invalid" }] });
}

@Controller("api/v1/me/studio/tickets")
export class TicketsController {
  @Get()
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const channel = channelOf(req);
      const items = await withActor(db(), me.ctx, (c) => ticketsOf(c, channel));
      if (items === null) throw new Refused("NOT_FOUND");
      res.json({ items });
    });
  }

  @Get(":id")
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const ticket = await withActor(db(), me.ctx, (c) => readTicket(c, pathId(req)));
      if (ticket === null) throw new Refused("NOT_FOUND");
      res.json(ticket);
    });
  }

  @Post()
  open(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const body = input(TicketOpenInput, req);
      // The staff log repeats the reason, so only codes that we know get into it.
      const reason = guideOf(body.reason) === undefined ? "OTHER" : body.reason;
      return perform(req, res, {
        me,
        operation: "ticket.open",
        body,
        effect: async (c) => {
          const made = await c.query<{ id: string | null }>(
            "select app.ticket_open($1, $2, $3, $4, $5) as id",
            [body.kind, body.id, reason, body.language, body.text],
          );
          const id = made.rows[0]?.id ?? null;
          if (id === null) throw new Refused("LIST_LIMIT");
          return { status: 201, ref: { id } };
        },
        render: (c, { id = "" }) => readTicket(c, id),
      });
    });
  }

  @Post(":id/lines")
  say(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, line] = [pathId(req), input(TicketLineInput, req)];
      return perform(req, res, {
        me,
        operation: "ticket.say",
        body: { id, ...line },
        effect: async (c) => {
          const said = await c.query<{ ok: boolean }>("select app.ticket_say($1, $2, $3) as ok", [
            id,
            line.language,
            line.text,
          ]);
          if (said.rows[0]?.ok !== true) throw new Refused("LIST_LIMIT");
          return { status: 201, ref: { id } };
        },
        render: (c) => readTicket(c, id),
      });
    });
  }
}
