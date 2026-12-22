// VD-414.08, VD-413.21 (plan 07): what else a creator calls a drama: a title in a second language, other spellings, the lead
// actors and a few story words. All of it finds the drama. A link or a phone number is refused; a blocked word is held, and so
// is a name in a language without a word list (VD-223).
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import { type Reading, readingOf } from "@tribe/policy";
import { NamesInput } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { Refused, input, pathId, perform, signed } from "../catalogue/reply";
import { openDrama, ownDrama } from "../catalogue/rows";

type Nullable<T> = T | null;
type Kind = "title" | "spelling" | "actor" | "story";
interface Name {
  kind: Kind;
  name: string;
  language: Nullable<string>;
  held: boolean;
}
interface Names extends NamesInput {
  /** Those with a blocked word: only their creator sees them. */
  held: string[];
}

async function read(c: PoolClient, id: string): Promise<Names> {
  await ownDrama(c, id);
  const { rows } = await c.query<Name>(
    "select kind, name, language, held from app.search_names where drama_id = $1 order by kind, place",
    [id],
  );
  const of = (kind: Kind) => rows.filter((row) => row.kind === kind).map((row) => row.name);
  const [title] = rows.filter((row) => row.kind === "title");
  return {
    title: title ? { name: title.name, language: title.language ?? "" } : null,
    spellings: of("spelling"),
    actors: of("actor"),
    story: of("story"),
    held: rows.filter((row) => row.held).map((row) => row.name),
  };
}

type Row = Omit<Name, "held"> & { place: number; plain: string; reading: Reading };
function rowsOf({ title, spellings, actors, story }: NamesInput): Row[] {
  const lists: [string, Kind, readonly string[]][] = [
    ["title.name", "title", title ? [title.name] : []],
    ["spellings", "spelling", spellings],
    ["actors", "actor", actors],
    ["story", "story", story],
  ];
  return lists.flatMap(([path, kind, names]) =>
    names.map((name, i) => {
      const language = kind === "title" ? (title?.language ?? null) : null;
      const reading = readingOf(name, language);
      if (reading.sign !== null)
        throw new Refused("VALIDATION_FAILED", { issues: [{ path, code: "invalid" }] });
      return { kind, place: i + 1, name, language, plain: reading.plain, reading };
    }),
  );
}

@Controller("api/v1/dramas/:id/names")
export class NamesController {
  @Get()
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async ({ ctx }) => {
      const id = pathId(req);
      const names = await withActor(db(), ctx, (c) => read(c, id));
      res.json(names);
    });
  }

  @Post()
  write(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const id = pathId(req);
      const body = input(NamesInput, req);
      const rows = rowsOf(body);
      return perform(req, res, {
        me,
        operation: "drama.names",
        body: { id, ...body },
        effect: async (c) => {
          await openDrama(c, id);
          await c.query("delete from app.search_names where drama_id = $1", [id]);
          await c.query(
            `insert into app.search_names (drama_id, kind, place, name, language, plain, reading)
             select $1, x.* from json_to_recordset($2) as x (kind text, place int, name text, language text, plain text, reading jsonb)`,
            [id, JSON.stringify(rows)],
          );
          return { status: 200, ref: { id } };
        },
        render: (c) => read(c, id),
      });
    });
  }
}
