// VD-913: the live page's three doors. Opening it is an act of its own that leaves one line in the staff log; the picture and the
// splits are only given to a session that has opened it. The database checks the role and the opening again.
import { Controller, Get, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { Operation } from "../shared";
import { obj, operation, text, whole } from "../safety/kit";
import { asStaff, type Work } from "../safety/staff";
import { newPass } from "./pass";

const textOr = (value: unknown, other: string): string =>
  typeof value === "string" ? value : other;
/** The one JSON value that a function of the database made. */
const answerOf =
  (name: "live_picture" | "live_split", value: string): Work =>
  async (c) => {
    const { rows } = await c.query<{ answer: object }>(`select app.${name}($1) as answer`, [value]);
    return rows[0]?.answer ?? null;
  };

@Controller("api/v1/staff/live")
export class LiveController {
  @Post()
  open(@Res() res: Response): Promise<void> {
    return asStaff(res, "openLive", async (c) => {
      await c.query("select app.open_live()");
      return { pass: newPass() };
    });
  }
  @Get()
  read(@Query("range") range: unknown, @Res() res: Response): Promise<void> {
    return asStaff(res, "readLive", answerOf("live_picture", textOr(range, "hour")));
  }
  @Get("splits")
  split(@Query("inside") inside: unknown, @Res() res: Response): Promise<void> {
    return asStaff(res, "splitLive", answerOf("live_split", textOr(inside, "")));
  }
}

const orNull = (type: string) => ({ type: [type, "null"] });
const listOf = (item: object) => ({ type: "array", items: item });
const query = (name: string, schema: object) => [{ name, in: "query", required: false, schema }];
const figure = obj({
  figure: text,
  value: orNull("number"),
  basis: orNull("integer"),
  at: orNull("string"),
});
const point = obj(
  {
    at: text,
    viewers: orNull("number"),
    success: orNull("number"),
    start_p95: orNull("number"),
    stalls: orNull("number"),
    errors: orNull("number"),
  },
  ["at"],
);
const row = obj({
  way: text,
  value: text,
  title: orNull("string"),
  people: whole,
  tries: whole,
  failed: whole,
  starts: whole,
  slow: whole,
  watched_ms: whole,
  stall_ms: whole,
});
const REFUSES = ["FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"] as const;
export const liveOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/staff/live",
    id: "openLive",
    summary: "Opens the live page: one line in the staff log, and a pass for the watcher outside",
    status: 201,
    output: obj({ pass: orNull("string") }),
    refuses: ["FORBIDDEN", "NOT_FOUND"],
  }),
  {
    ...operation({
      route: "get /api/v1/staff/live",
      id: "readLive",
      summary: "The nine figures with their age, their line and the marks on it",
      output: obj({
        now: text,
        range: text,
        figures: listOf(figure),
        line: listOf(point),
        marks: listOf(obj({ at: text, kind: text, what: text, who: text })),
      }),
      refuses: ["VALIDATION_FAILED", ...REFUSES],
    }),
    parameters: query("range", { type: "string", enum: ["hour", "fortnight", "year"] }),
  },
  {
    ...operation({
      route: "get /api/v1/staff/live/splits",
      id: "splitLive",
      summary: "The last five minutes split seven ways, for everybody or inside one value",
      output: obj({ minute: orNull("string"), inside: text, rows: listOf(row) }),
      refuses: REFUSES,
    }),
    parameters: query("inside", text),
  },
];
