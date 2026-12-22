// VD-617: two to five dramas or episodes of one channel side by side, by one rule and over the same time.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { type Compared, CompareQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { Refused, signed } from "../catalogue/reply";
import { type Line, averageOf, bestOf, hidden, lineOf, totalOf } from "./compare-lines";
import { read } from "./compare-rows";

function itemOf(line: Line, unit: Compared["unit"]) {
  const { id, title, drama, number, released } = line.thing;
  const few = unit === "hour" ? hidden(line) : new Set();
  return {
    id,
    title,
    drama,
    number,
    released_at: Number.isFinite(released) ? new Date(released).toISOString() : null,
    complete: line.complete,
    ...totalOf(line.steps),
    average: unit === "day" ? averageOf(line) : null,
    line: line.steps.map(({ at, views, played_ms, state }) => ({
      at,
      views: few.has(at) ? null : views,
      watched_ms: few.has(at) ? null : played_ms,
      closed: state === "closed",
    })),
  };
}
async function compare(c: PoolClient, asked: Compared) {
  const { things, ...numbers } = await read(c, asked);
  const lines = things.map((thing) => lineOf(thing, asked, numbers));
  return {
    unit: asked.unit,
    units: asked.units,
    counted_to: new Date(numbers.countedTo).toISOString(),
    items: lines.map((line) => itemOf(line, asked.unit)),
    best: bestOf(lines),
  };
}
@Controller("api/v1/me/studio/compare")
export class CompareController {
  @Get()
  async show(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const asked = validate(CompareQuery, req.query);
      if (!asked.ok) throw new Refused("VALIDATION_FAILED", { issues: asked.issues });
      res.status(200).json(await withActor(db(), me.ctx, (c) => compare(c, asked.value)));
    });
  }
}
