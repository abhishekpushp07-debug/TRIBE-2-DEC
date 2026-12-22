// VD-601.13: a creator finds his own dramas and episodes, in Hindi or in Roman letters, by title or by number.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { StudioFindQuery } from "@tribe/validators";
import { keyRules } from "../feed/search-key";
import { studio } from "./door";
import { FIND, PAGE } from "./find-sql";

/** Said beside a number, these mean an episode and are no part of a title. */
const EPISODE = ["episode", "ep", "part", "number", "bhag", "kadi", "hissa"];
const LAST = 500;

/** The query as a key and its words, then both without the number of an episode, and that number. */
async function read(q: string): Promise<[string, string[], string, string[], number | null]> {
  const [rule] = await keyRules();
  const key = rule?.key(q) ?? "";
  const words = key.split(" ").filter((word) => word !== "");
  const at = words.findLastIndex((word) => /^\d{1,3}$/u.test(word) && Number(word) <= LAST);
  if (at === -1) return [key, words, key, words, null];
  const beside = new Set(EPISODE.map((word) => rule?.key(word)));
  const rest = words.filter((word, i) => i !== at && !beside.has(word));
  return [key, words, rest.join(" "), rest, Number(words[at])];
}

interface Found {
  channel: string | null;
  items: object[];
}
async function find(c: PoolClient, asked: StudioFindQuery): Promise<object | null> {
  const { channel, q, state, sort, after } = asked;
  const values = [channel ?? null, ...(await read(q)), state ?? null, sort, after];
  const { rows } = await c.query<Found>(FIND, values);
  const [found] = rows;
  if (found?.channel == null) return null;
  const items = found.items.slice(0, PAGE);
  return { items, next: found.items.length > PAGE ? String(after + PAGE) : null };
}

@Controller("api/v1/me/studio")
export class StudioFindController {
  @Get("find")
  find(@Req() req: Request, @Res() res: Response): Promise<void> {
    return studio(req, res, { query: StudioFindQuery, read: find });
  }
}
