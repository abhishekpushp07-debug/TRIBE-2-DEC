// VD-714: names that copy a protected one, and the verified mark that two people of the staff give.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { MarkInput, NameDecideInput, ProtectInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { bodyOf, idAndBody, listOf, obj, operation, text, yes } from "./kit";
import { allRows, asStaff, oneRow } from "./staff";

const NAMES = `select id, channel_id as "channelId", handle, name, shown, "like", live, words, again, due_at as "dueAt" from app.name_desk()`;
const MARKS = `select id, handle, name, asked_at as "askedAt", mine from app.mark_desk()`;

@Controller("api/v1/staff")
export class NamesController {
  @Get("names") async names(@Res() res: Response): Promise<void> {
    await asStaff(res, "listNames", allRows(NAMES));
  }

  @Post("names") async protect(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(ProtectInput, req, res);
    if (input === null) return;
    const args = [input.name, input.reason];
    await asStaff(res, "protectName", oneRow("select app.protect_name($1, $2) as id", args));
  }

  @Post("names/:id/decide") async decide(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(NameDecideInput, req, res);
    if (given === null) return;
    const args = [given.id, given.input.allow, given.input.reason];
    const work = oneRow("select app.decide_name($1, $2, $3) as allowed", args);
    await asStaff(res, "decideName", work);
  }

  @Get("marks") async marks(@Res() res: Response): Promise<void> {
    await asStaff(res, "listMarks", allRows(MARKS));
  }

  @Post("channels/:id/mark") async mark(@Req() req: Request, @Res() res: Response): Promise<void> {
    const given = idAndBody(MarkInput, req, res);
    if (given === null) return;
    const args = [given.id, given.input.on, given.input.reason];
    await asStaff(res, "markChannel", oneRow("select * from app.mark_channel($1, $2, $3)", args));
  }
}

const maybe = { type: ["string", "null"] };
const NAME = obj({
  id: text,
  channelId: text,
  handle: maybe,
  name: { ...text, description: "The name that waits" },
  shown: { ...text, description: "The name everyone sees now" },
  like: { ...text, description: "The protected name it copies; the channel is never told" },
  live: { ...yes, description: "The channel had this name before the other one was protected" },
  words: maybe,
  again: { ...yes, description: "An appeal against another person's no" },
  dueAt: text,
});
export const nameOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/names",
    id: "listNames",
    summary: "Staff: names that wait for a person, what is due first",
    output: listOf(NAME),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/names",
    id: "protectName",
    summary:
      "Seniors: protect a name; names that copy it wait from now on, and older ones are listed",
    input: ProtectInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/names/{id}/decide",
    id: "decideName",
    summary: "Staff: let a name go in, or not; the channel can appeal once",
    input: NameDecideInput,
    output: obj({ allowed: yes }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "get /api/v1/staff/marks",
    id: "listMarks",
    summary: "Staff: channels that wait for the second person, or for a check of their new name",
    output: listOf(obj({ id: text, handle: maybe, name: text, askedAt: text, mine: yes })),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "post /api/v1/staff/channels/{id}/mark",
    id: "markChannel",
    summary:
      "Staff: one person asks for the verified mark, another one gives it, either takes it off",
    input: MarkInput,
    output: obj({ verified: yes, waits: yes }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"],
  }),
];
