// Leaving (VD-719) and one's own data (VD-720). The door does not yet ask for the PIN before POST deletion.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { DeletionInput } from "@tribe/validators";
import { refuseAfterReset } from "../../session";
import { type Operation, strict } from "../shared";
import { bodyOf, listOf, obj, operation, text, whole, yes } from "./kit";
import { type Work, allRows, asMember, oneRow } from "./staff";
import { newReceipt } from "./ticket";

const LEAVING = `select s.* from jsonb_to_record(app.deletion_state()) as s
  (state text, receipt text, "askedAt" timestamptz, "eraseAt" timestamptz, "dueAt" timestamptz, dramas int, planned int, uploads int, holders int, "accessRecords" int)`;
const ASK = LEAVING.replace("app.deletion_state()", "app.delete_account($1)");
const MINE = `select id, state, asked_at as "askedAt", ends_at as "endsAt", bytes, 5 - downloads as "downloadsLeft"
  from app.exports where account_id = app.me() order by asked_at desc limit 20`;

@Controller("api/v1/me")
export class AccountController {
  @Get("deletion") async leaving(@Res() res: Response): Promise<void> {
    await asMember(res, oneRow(LEAVING, []));
  }

  @Post("deletion") async leave(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (bodyOf(DeletionInput, req, res) === null || (await strict(res)) === null) return;
    const ask = oneRow(ASK, [newReceipt()]);
    const work: Work = async (c) => {
      await refuseAfterReset(c); // whoever holds the SIM can set a new PIN
      return await ask(c);
    };
    await asMember(res, work, 201);
  }

  @Post("deletion/undo") async stay(@Res() res: Response): Promise<void> {
    await asMember(res, async (c) => {
      const { rows } = await c.query<{ done: boolean }>("select app.undo_deletion() as done");
      if (rows[0]?.done === true) return { undone: true };
      throw Object.assign(new Error("nothing to undo"), { code: "TS004" });
    });
  }

  @Get("exports") async files(@Res() res: Response): Promise<void> {
    await asMember(res, allRows(MINE));
  }

  @Post("exports") async ask(@Res() res: Response): Promise<void> {
    await asMember(res, oneRow("select app.export_ask() as id", []), 201);
  }
}

const maybe = { type: ["string", "null"] };
const STATE = obj({
  state: { type: "string", enum: ["none", "waiting", "erasing", "done"] },
  receipt: maybe,
  askedAt: maybe,
  eraseAt: maybe,
  dueAt: maybe,
  dramas: whole,
  planned: whole,
  uploads: whole,
  holders: whole,
  accessRecords: {
    ...whole,
    description: "Numbered records of access that stay by law, without the person",
  },
});
const FILE = obj({
  id: text,
  state: { type: "string", enum: ["asked", "ready", "gone"] },
  askedAt: text,
  endsAt: maybe,
  bytes: { type: ["integer", "null"] },
  downloadsLeft: whole,
});
export const accountOperations: readonly Operation[] = [
  operation({
    route: "get /api/v1/me/deletion",
    id: "getDeletion",
    summary:
      "Whether the caller is leaving, until when they can stay, and what leaving would touch",
    output: STATE,
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/deletion",
    id: "deleteAccount",
    summary: "Leave: hidden and signed out at once, 14 days to undo, erased by day 30",
    input: DeletionInput,
    status: 201,
    output: STATE,
    refuses: ["VALIDATION_FAILED", "MOVE_REFUSED", "REQUEST_OPEN", "HELD_AFTER_RESET"],
  }),
  operation({
    route: "post /api/v1/me/deletion/undo",
    id: "undoDeletion",
    summary: "Stay: everything is back as it was",
    output: obj({ undone: yes }),
    refuses: ["MOVE_REFUSED"],
  }),
  operation({
    route: "get /api/v1/me/exports",
    id: "listExports",
    summary: "The caller's data files and how long each can be fetched",
    output: listOf(FILE),
    refuses: [],
  }),
  operation({
    route: "post /api/v1/me/exports",
    id: "askExport",
    summary: "Ask for one zip with everything we keep about the caller; one request at a time",
    status: 201,
    output: obj({ id: text }),
    refuses: [],
  }),
  operation({
    route: "get /api/v1/me/exports/{id}/file",
    id: "getExportFile",
    summary: "The zip itself, for its owner, 7 days and 5 times",
    media: "application/zip",
    output: { type: "string", format: "binary" },
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  }),
];
