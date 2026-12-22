// VD-110, VD-115, VD-116 (plan 07): release, schedule, hide and show, for a drama and for a range of its episodes. The
// database refuses every move that is not listed (0020); this file asks first, so one answer names everything in the way.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { systemClock } from "@tribe/policy";
import { DramaSchedule, EpisodeRange, EpisodeSchedule } from "@tribe/validators";
import { Refused, input, pathId, perform, signed } from "./reply";
import { type Drama, openDrama, ownDrama, ownEpisodes } from "./rows";
import { readAgain } from "./texts";

const MOVES = {
  release: { from: ["draft", "scheduled"], to: "published" },
  schedule: { from: ["draft", "scheduled"], to: "scheduled" },
  unschedule: { from: ["scheduled"], to: "draft" },
  hide: { from: ["published"], to: "hidden" },
  show: { from: ["hidden"], to: "published" },
} as const;
interface Move {
  readonly from: readonly string[];
  readonly to: string;
  readonly at: string | null;
}
type Name = "release" | "hide" | "show";
const plan = (at: string | null): Move => ({
  ...MOVES[at === null ? "unschedule" : "schedule"],
  at,
});

const goesOut = ({ to }: Move): boolean => to === "published" || to === "scheduled";

function ahead({ at }: Move): void {
  if (at === null || new Date(at) > systemClock.now()) return;
  throw new Refused("VALIDATION_FAILED", { issues: [{ path: "release_at", code: "past" }] });
}

/** Everything a drama still lacks before anyone may see it; the same rule as dramas_details_check. */
function lacking({ genres, rating, ai_made, descriptors }: Drama): object[] {
  const rated = rating !== null && rating !== "U";
  const lacks = {
    genres: genres.length === 0,
    rating: rating === null,
    ai_made: ai_made === null,
    descriptors: rated && descriptors.length === 0,
  };
  const missing = Object.entries(lacks).filter(([, lack]) => lack);
  return missing.map(([path]) => ({ path, code: "missing" }));
}

async function moveDrama(c: PoolClient, id: string, move: Move): Promise<void> {
  ahead(move);
  const drama = await openDrama(c, id);
  if (!move.from.includes(drama.state)) throw new Refused("MOVE_REFUSED");
  const issues = goesOut(move) ? lacking(drama) : [];
  if (issues.length > 0) throw new Refused("DETAILS_MISSING", { issues });
  if (goesOut(move)) {
    const later = `select number from app.episodes where drama_id = $1 and number > 5 and state = 'published' limit 1`;
    if ((await c.query(later, [id])).rowCount === 1) await firstFive(c, id);
  }
  await c.query("update app.dramas set state = $2, release_at = $3 where id = $1", [
    id,
    move.to,
    move.at,
  ]);
}

interface Range {
  readonly from: number;
  readonly to: number;
}
interface Slot {
  number: number;
  state: string;
  ready: boolean;
}
function check(slots: readonly Slot[], move: Move): void {
  if (slots.length === 0) throw new Refused("NOT_FOUND");
  const stuck = slots.filter((slot) => !move.from.includes(slot.state));
  if (stuck.length > 0) {
    const removed = stuck.some((slot) => slot.state === "removed");
    const issues = stuck.map((slot) => ({ path: `episodes.${slot.number}`, code: slot.state }));
    throw new Refused(removed ? "REMOVED_BY_PLATFORM" : "MOVE_REFUSED", { issues });
  }
  const unready = move.to === "published" ? slots.filter((slot) => !slot.ready) : [];
  if (unready.length === 0) return;
  const issues = unready.map((slot) => ({ path: `episodes.${slot.number}`, code: "not_ready" }));
  throw new Refused("VIDEO_NOT_READY", { issues });
}

function refuseFive(numbers: readonly number[], code: string): void {
  if (numbers.length === 0) return;
  const issues = numbers.map((number) => ({ path: `episodes.${number}`, code }));
  throw new Refused("FREE_EPISODES_FIRST", { issues });
}
/** Episode 6 and later wait for the first five; those that keep them in are named. */
async function firstFive(c: PoolClient, id: string): Promise<void> {
  const five = await c.query<{ missing: number[] }>("select app.five_missing($1) as missing", [id]);
  refuseFive(five.rows[0]?.missing ?? [], "not_released");
}
/** Ruling 55: none of the first five leaves a public drama while a later one is up; those are named. */
async function laterFirst(c: PoolClient, id: string): Promise<void> {
  const later = await c.query<{ number: number }>(
    `select e.number from app.episodes e join app.dramas d on d.id = e.drama_id
     where d.id = $1 and d.state = 'published' and e.number > 5 and e.state = 'published' order by e.number`,
    [id],
  );
  refuseFive(
    later.rows.map((e) => e.number),
    "published",
  );
}

interface Target extends Range {
  readonly id: string;
}
const CHANGE = `update app.episodes set state = $4, release_at = $5 where drama_id = $1 and number between $2 and $3`;
/** The database ends a statement after 900 ms, and an episode that goes out takes one or two of them on a busy machine. */
const AT_ONCE = 100;
async function change(c: PoolClient, { id, from, to }: Target, move: Move): Promise<void> {
  const last = Math.min(to, from + AT_ONCE - 1);
  await c.query(CHANGE, [id, from, last, move.to, move.at]);
  if (last < to) await change(c, { id, from: last + 1, to }, move);
}

/** The whole range or none of it. The first five go out before the rest and leave after them (TR003). */
async function moveEpisodes(c: PoolClient, { id, from, to }: Target, move: Move): Promise<void> {
  ahead(move);
  await openDrama(c, id);
  const slots = await c.query<Slot>(
    `select e.number, e.state, exists (select from app.media_assets m where m.id = e.media_id and m.state = 'ready') as ready
     from app.episodes e where e.drama_id = $1 and e.number between $2 and $3 order by e.number for no key update of e`,
    [id, from, to],
  );
  check(slots.rows, move);
  const first = () => change(c, { id, from, to: Math.min(to, 5) }, move);
  const rest = () => change(c, { id, from: Math.max(from, 6), to }, move);
  if (move.to === "hidden") {
    await rest();
    if (from <= 5) await laterFirst(c, id);
    await first();
    return;
  }
  await first();
  if (move.to === "published" && to > 5) await firstFive(c, id);
  await rest();
}

function dramaMove(req: Request, res: Response, name?: Name): Promise<void> {
  return signed(res, async (me) => {
    const id = pathId(req);
    const move = name ? { ...MOVES[name], at: null } : plan(input(DramaSchedule, req).release_at);
    if (goesOut(move)) await readAgain(me.ctx, id);
    await perform(req, res, {
      me,
      operation: "drama.move",
      body: { id, ...move },
      effect: async (c) => {
        await moveDrama(c, id, move);
        return { status: 200, ref: { id } };
      },
      render: (c) => ownDrama(c, id),
    });
  });
}

function episodeMove(req: Request, res: Response, name?: Name): Promise<void> {
  return signed(res, async (me) => {
    const id = pathId(req);
    const {
      release_at = null,
      from,
      to = from,
    } = input<{
      from: number;
      to?: number | undefined;
      release_at?: string | null;
    }>(name ? EpisodeRange : EpisodeSchedule, req);
    const move = name ? { ...MOVES[name], at: null } : plan(release_at);
    if (goesOut(move)) await readAgain(me.ctx, id, { from, to });
    await perform(req, res, {
      me,
      operation: "episodes.move",
      body: { id, range: [from, to], ...move },
      effect: async (c) => {
        await moveEpisodes(c, { id, from, to }, move);
        return { status: 200, ref: { id } };
      },
      render: (c) => ownEpisodes(c, id, { from, to }),
    });
  });
}

@Controller("api/v1/dramas/:id")
export class MoveController {
  @Post("release")
  release(@Req() req: Request, @Res() res: Response): Promise<void> {
    return dramaMove(req, res, "release");
  }
  @Post("schedule")
  schedule(@Req() req: Request, @Res() res: Response): Promise<void> {
    return dramaMove(req, res);
  }
  @Post("hide")
  hide(@Req() req: Request, @Res() res: Response): Promise<void> {
    return dramaMove(req, res, "hide");
  }
  @Post("show")
  show(@Req() req: Request, @Res() res: Response): Promise<void> {
    return dramaMove(req, res, "show");
  }

  @Post("episodes/release")
  releaseEpisodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    return episodeMove(req, res, "release");
  }
  @Post("episodes/schedule")
  scheduleEpisodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    return episodeMove(req, res);
  }
  @Post("episodes/hide")
  hideEpisodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    return episodeMove(req, res, "hide");
  }
  @Post("episodes/show")
  showEpisodes(@Req() req: Request, @Res() res: Response): Promise<void> {
    return episodeMove(req, res, "show");
  }
}
