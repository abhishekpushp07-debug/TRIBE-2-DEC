// VD-110, VD-115, VD-116 (plan 07): release, schedule, hide and show, for a drama and for a range of its episodes. The
// database refuses every move that is not listed (0020); this file asks first, so one answer names everything in the way.
import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { systemClock } from "@tribe/policy";
import { DramaSchedule, EpisodeRange, EpisodeSchedule } from "@tribe/validators";
import { Refused, input, pathId, perform, signed } from "./reply";
import { type Drama, openDrama, ownDrama, ownEpisodes } from "./rows";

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
  const issues = move.to === "published" || move.to === "scheduled" ? lacking(drama) : [];
  if (issues.length > 0) throw new Refused("DETAILS_MISSING", { issues });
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

/** Episode 6 and later wait for the first five; those that neither went out nor go now are named. */
async function firstFive(c: PoolClient, { id, from, to }: Range & { id: string }): Promise<void> {
  const missing = await c.query<{ n: number }>(
    `select n from generate_series(1, 5) n where not exists (select from app.episodes e where e.drama_id = $1
       and e.number = n and (e.published_at is not null or n between $2 and $3)) order by n`,
    [id, from, to],
  );
  if (missing.rows.length === 0) return;
  const issues = missing.rows.map(({ n }) => ({ path: `episodes.${n}`, code: "not_released" }));
  throw new Refused("FREE_EPISODES_FIRST", { issues });
}

/** The whole range or none of it. The first five go before the rest, which wait for them (TR003). */
async function moveEpisodes(
  c: PoolClient,
  { id, from, to }: Range & { id: string },
  move: Move,
): Promise<void> {
  ahead(move);
  await openDrama(c, id);
  const slots = await c.query<Slot>(
    `select e.number, e.state, exists (select from app.media_assets m where m.id = e.media_id and m.state = 'ready') as ready
     from app.episodes e where e.drama_id = $1 and e.number between $2 and $3 order by e.number for no key update of e`,
    [id, from, to],
  );
  check(slots.rows, move);
  if (move.to === "published" && to > 5) await firstFive(c, { id, from, to });
  const change = `update app.episodes set state = $4, release_at = $5 where drama_id = $1 and number between $2 and $3`;
  await c.query(change, [id, from, Math.min(to, 5), move.to, move.at]);
  await c.query(change, [id, Math.max(from, 6), to, move.to, move.at]);
}

function dramaMove(req: Request, res: Response, name?: Name): Promise<void> {
  return signed(res, (me) => {
    const id = pathId(req);
    const move = name ? { ...MOVES[name], at: null } : plan(input(DramaSchedule, req).release_at);
    return perform(req, res, {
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
  return signed(res, (me) => {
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
    return perform(req, res, {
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
