// VD-617.04: does an episode do better or worse than usual for its drama? Its views are held against those that the ten episodes
// nearest in number had at the same age, and never against their whole life.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { pathId, signed } from "../catalogue/reply";
import type { Span } from "./compare-lines";
import { EPISODES, type Row, byId, closedTimes, mine } from "./compare-rows";

const HOUR = 3_600_000;
const LONGEST = 28 * 24;
const NEAR = 10;
/** With the episode itself that makes the five below which nothing is usual yet. */
const LEAST = 4;

interface Episode {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  /** Hours since the release in which it was open without a break: whole hours in the first day, then whole days. */
  readonly hours: number;
  readonly closed: boolean;
  readonly steps: readonly { hour: number; views: number }[];
}
const viewsIn = ({ steps }: Episode, hours: number) =>
  steps.reduce((sum, step) => sum + (step.hour < hours ? step.views : 0), 0);

/** The middle half of these numbers, wider on both sides by its own width, or by twice what chance alone moves a count. */
function rangeOf(sorted: readonly number[]) {
  const cut = (part: number) => {
    const place = (sorted.length - 1) * part;
    const [low = 0, high = low] = sorted.slice(Math.floor(place));
    return low + (high - low) * (place % 1);
  };
  const wide = Math.max(cut(0.75) - cut(0.25), 2 * Math.sqrt(cut(0.5)));
  return { from: Math.max(0, Math.ceil(cut(0.25) - wide)), to: Math.floor(cut(0.75) + wide) };
}
function markOf(views: number, usual: { from: number; to: number }) {
  if (views > usual.to) return "better";
  return views < usual.from ? "worse" : "usual";
}
/** Beside its numbers either a mark and the usual range, or the reason why there is none. */
function judged(episode: Episode, all: readonly Episode[]) {
  const { id, number, title, hours, closed } = episode;
  const views = viewsIn(episode, hours);
  const about = { id, number, title, hours, views };
  const none = { ...about, usual: null, mark: null };
  if (hours === 0) return { ...none, why: closed ? "closed" : "too_new" };
  const near = all
    .filter((other) => other !== episode && other.hours >= hours)
    .toSorted((a, b) => Math.abs(a.number - number) - Math.abs(b.number - number))
    .slice(0, NEAR);
  if (near.length < LEAST) return { ...none, why: "few_episodes" };
  const usual = rangeOf(near.map((other) => viewsIn(other, hours)).toSorted((a, b) => a - b));
  return { ...about, usual, mark: markOf(views, usual), why: null };
}

/** How long it was open from its release on. A break under an hour is none. */
function openHours(released: number, gaps: readonly Span[], countedTo: number) {
  const breaks = gaps.filter((gap) => gap.to - gap.from >= HOUR && gap.to > released);
  const end = Math.min(countedTo, ...breaks.map((gap) => gap.from));
  const hours = Math.min(LONGEST, Math.max(0, Math.floor((end - released) / HOUR)));
  return { hours: hours < 24 ? hours : hours - (hours % 24), closed: breaks.length > 0 };
}
async function usual(c: PoolClient, drama: string) {
  const { rows } = await c.query<Row & { number: number; published_at: Date }>(
    `${EPISODES} where e.drama_id = $1 and e.published_at is not null order by e.number`,
    [drama],
  );
  const channel = await mine(c, rows);
  const ids = rows.map((row) => row.id);
  const { closed, countedTo } = await closedTimes(c, channel, ids);
  const steps = await c.query<{ id: string; hour: number; views: number }>(
    "select subject_id as id, hour, views::float8 from app.studio_ages($1, $2)",
    [channel, ids],
  );
  const read = byId(steps.rows);
  const episodes = rows.map(({ id, number, title, published_at }) => ({
    id,
    number,
    title,
    steps: read.get(id) ?? [],
    ...openHours(published_at.getTime(), closed.get(id) ?? [], countedTo.getTime()),
  }));
  return {
    counted_to: countedTo.toISOString(),
    episodes: episodes.map((episode) => judged(episode, episodes)),
  };
}
@Controller("api/v1/me/studio/dramas")
export class UsualController {
  @Get(":id/usual")
  async show(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const drama = pathId(req);
      res.status(200).json(await withActor(db(), me.ctx, (c) => usual(c, drama)));
    });
  }
}
