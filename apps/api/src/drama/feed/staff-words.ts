// VD-419.06 (plan 07): a reviewer or a senior takes a word out of the suggestions and the trending words. The next answer is
// without it, in every spelling and language, and the copies in front of the API live for less than a minute.
import { Controller, Post, Req, Res } from "@nestjs/common";
import { WordOutInput } from "@tribe/validators";
import type { Request, Response } from "express";
import { bodyOf } from "../safety/kit";
import { asStaff, oneRow } from "../safety/staff";

@Controller("api/v1/staff/words-out")
export class StaffWordsController {
  @Post()
  async takeOut(@Req() req: Request, @Res() res: Response): Promise<void> {
    const input = bodyOf(WordOutInput, req, res);
    if (input === null) return;
    const work = oneRow("select app.take_out_word($1, $2) as id", [input.text, input.reason]);
    await asStaff(res, "takeOutWord", work);
  }
}
