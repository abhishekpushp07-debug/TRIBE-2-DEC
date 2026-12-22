// VD-111, VD-113, VD-114 (plan 07): episode slots. A slot has one number over the whole drama; the first release freezes it.
import { Controller, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { EpisodeEdit, EpisodesInput, EpisodesOrder, EpisodesRename } from "@tribe/validators";
import { db, withActor } from "../../db";
import { Refused, expected, input, pathId, perform, signed } from "./reply";
import { type Episode, LAST, openDrama, ownDrama, ownEpisodes } from "./rows";
import { check, passed } from "./texts";

interface Place {
  number: number;
  season?: number | undefined;
}
/** The season at each number. A slot that names none stands in that of the slot before it. */
export function seasonsAlong(slots: readonly Place[]): Map<number, number> {
  const seasons = new Map<number, number>();
  let last = 1;
  for (const { number, season = last } of slots.toSorted((a, b) => a.number - b.number)) {
    seasons.set(number, season);
    last = season;
  }
  return seasons;
}
/** Every number that is not taken, the lowest first. */
export function freeNumbers(taken: Iterable<number | undefined>): number[] {
  const used = new Set(taken);
  return Array.from({ length: LAST }, (_, i) => i + 1).filter((n) => !used.has(n));
}

/** Slots without a number get the lowest free ones. The drama is locked, so two calls never pick the same. */
export async function add(
  c: PoolClient,
  id: string,
  slots: EpisodesInput["episodes"],
): Promise<void> {
  const drama = await openDrama(c, id);
  const { rows: held } = await c.query<Place>(
    "select number, season from app.episodes where drama_id = $1",
    [drama.id],
  );
  const free = freeNumbers([...held, ...slots].map((slot) => slot.number));
  const numbers = slots.map((slot) => slot.number ?? free.shift()).filter((n) => n !== undefined);
  if (numbers.length < slots.length) {
    const limit = { code: "maximum", maximum: LAST, left: LAST - held.length };
    throw new Refused("EPISODES_FULL", { issues: [{ path: "episodes", ...limit }] });
  }
  const places = numbers.map((number, i) => ({ number, season: slots[i]?.season }));
  const seasons = seasonsAlong([...held, ...places]);
  const made = await c.query<{ id: string; text: string }>(
    `insert into app.episodes (drama_id, owner_id, number, season, title)
     select $1, (select app.me()), slot.* from unnest($2::int[], $3::int[], $4::text[]) slot returning id, title as text`,
    [id, numbers, numbers.map((n) => seasons.get(n)), slots.map((slot) => slot.title ?? "")],
  );
  const titles = made.rows.filter(({ text }) => text !== "");
  await check(
    c,
    drama.language,
    titles.map((title) => ({ ...title, kind: "episode", field: "title" })),
  );
}

async function rename(c: PoolClient, id: string, slots: EpisodesRename["episodes"]): Promise<void> {
  const { language } = await openDrama(c, id);
  const texts = slots.flatMap(({ id: slot, title: text }) =>
    text === undefined ? [] : [{ kind: "episode" as const, id: slot, field: "title", text }],
  );
  const held = await check(c, language, texts);
  // An episode that is out keeps its title until the new one has passed (VD-223).
  const changed = await c.query(
    `update app.episodes e set title = case when e.state = 'published' and e.id = any($5) then e.title else coalesce(slot.title, e.title) end,
       season = coalesce(slot.season, e.season)
     from unnest($2::uuid[], $3::text[], $4::int[]) slot (id, title, season) where e.id = slot.id and e.drama_id = $1`,
    [
      id,
      slots.map((s) => s.id),
      slots.map((s) => s.title),
      slots.map((s) => s.season),
      held.map((text) => text.id),
    ],
  );
  if (changed.rowCount !== slots.length) throw new Refused("NOT_FOUND");
}

/** The named drafts share out the numbers they hold now, lowest first in the order given. A number keeps its season. */
async function reorder(c: PoolClient, id: string, ids: readonly string[]): Promise<void> {
  await openDrama(c, id);
  const found = await c.query<{ state: string; released: boolean }>(
    `select state, published_at is not null as released from app.episodes
     where drama_id = $1 and id = any($2::uuid[]) for no key update`,
    [id, ids],
  );
  if (found.rowCount !== ids.length) throw new Refused("NOT_FOUND");
  if (found.rows.some((e) => e.released)) throw new Refused("EPISODE_NUMBER_FROZEN");
  if (found.rows.some((e) => e.state !== "draft")) throw new Refused("MOVE_REFUSED");
  await c.query(
    `update app.episodes e set number = held.number, season = held.season
     from unnest($2::uuid[]) with ordinality wanted (id, place)
     join (select number, season, row_number() over (order by number) as place from app.episodes
       where drama_id = $1 and id = any($2::uuid[])) held using (place)
     where e.id = wanted.id`,
    [id, ids],
  );
}

interface Edit {
  readonly body: EpisodeEdit;
  readonly revision: number;
}
async function change(
  c: PoolClient,
  [drama, id]: readonly [string, string],
  { body, revision }: Edit,
): Promise<Episode | undefined> {
  const { language } = await openDrama(c, drama);
  const found = await c.query<{ state: string; revision: number }>(
    "select state, revision from app.episodes where drama_id = $1 and id = $2 for no key update",
    [drama, id],
  );
  const [slot] = found.rows;
  if (!slot) throw new Refused("NOT_FOUND");
  if (slot.revision !== revision) throw new Refused("REVISION_CHANGED");
  const kept = await passed(c, { kind: "episode", id, language }, body);
  const members = "title, synopsis, season, number, language, rating, descriptors";
  const changed = await c.query<{ number: number }>(
    `update app.episodes e set (${members}) = (select ${members} from jsonb_populate_record(e, $2::jsonb)) where id = $1 returning number`,
    [id, JSON.stringify(slot.state === "published" ? kept : body)],
  );
  const number = changed.rows[0]?.number ?? 0;
  return (await ownEpisodes(c, drama, { from: number, to: number })).episodes[0];
}

@Controller("api/v1/dramas/:id/episodes")
export class EpisodeController {
  @Get()
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const id = pathId(req);
      const list = await withActor(db(), me.ctx, async (c) => {
        await ownDrama(c, id);
        return ownEpisodes(c, id);
      });
      res.json(list);
    });
  }

  @Post()
  add(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, body] = [pathId(req), input(EpisodesInput, req)];
      return perform(req, res, {
        me,
        operation: "episodes.add",
        body: { id, ...body },
        effect: async (c) => {
          await add(c, id, body.episodes);
          return { status: 201, ref: { id } };
        },
        render: (c) => ownEpisodes(c, id),
      });
    });
  }

  @Post("rename")
  rename(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, body] = [pathId(req), input(EpisodesRename, req)];
      return perform(req, res, {
        me,
        operation: "episodes.rename",
        body: { id, ...body },
        effect: async (c) => {
          await rename(c, id, body.episodes);
          return { status: 200, ref: { id } };
        },
        render: (c) => ownEpisodes(c, id),
      });
    });
  }

  @Post("order")
  order(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const [id, body] = [pathId(req), input(EpisodesOrder, req)];
      return perform(req, res, {
        me,
        operation: "episodes.order",
        body: { id, ...body },
        effect: async (c) => {
          await reorder(c, id, body.ids);
          return { status: 200, ref: { id } };
        },
        render: (c) => ownEpisodes(c, id),
      });
    });
  }

  @Patch(":episode")
  edit(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const slot = [pathId(req), pathId(req, "episode")] as const;
      const edit = { body: input(EpisodeEdit, req), revision: expected(req) };
      res.json(await withActor(db(), me.ctx, (c) => change(c, slot, edit)));
    });
  }
}
