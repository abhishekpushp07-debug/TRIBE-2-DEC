// VD-516.12: staff change the platform's list of words, and the next comment is judged by it, whichever process takes it.
import { Controller, Delete, Get, Param, Put, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { normal } from "@tribe/policy";
import { StaffWordInput } from "@tribe/validators";
import { bodyOf, idParam, listOf, obj, operation, text, yes } from "../safety/kit";
import { allRows, asStaff, oneRow } from "../safety/staff";
import type { Operation } from "../shared";

@Controller("api/v1/staff/words")
export class StaffWordsController {
  @Get() async list(@Res() res: Response): Promise<void> {
    await asStaff(res, "listWords", allRows("select * from app.staff_words()"));
  }

  @Put() async add(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(StaffWordInput, req, res);
    if (input === null) return;
    const args = [normal(input.word), input.word, input.category];
    await asStaff(res, "addWord", oneRow("select app.staff_word($1, $2, $3) as id", args));
  }

  @Delete(":id") async remove(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (idParam(id, res))
      await asStaff(res, "removeWord", oneRow("select app.staff_word_out($1) as removed", [id]));
  }
}

const WORD = obj({ id: text, word: text, category: text });
export const STAFF_WORD_OPERATIONS: readonly Operation[] = [
  operation({
    route: "get /api/v1/staff/words",
    id: "listWords",
    summary: "The platform's words that hold a comment",
    output: listOf(WORD),
    refuses: ["FORBIDDEN"],
  }),
  operation({
    route: "put /api/v1/staff/words",
    id: "addWord",
    summary: "Add a word, or move it to another category; all its spellings are one word",
    input: StaffWordInput,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
  operation({
    route: "delete /api/v1/staff/words/{id}",
    id: "removeWord",
    summary: "Take a word out; comments that wait for it still wait",
    output: obj({ removed: yes }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
];
