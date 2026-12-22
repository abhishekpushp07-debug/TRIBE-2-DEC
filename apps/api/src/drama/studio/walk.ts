// VD-612: how many people watched each episode and went on to the next, where most of them are lost, what the wall does at each
// place it stood, and which locked episodes people ask for. All from sums that the worker keeps; no raw record is read.
import { Controller, Get, Param, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { InterestQuery, WalkQuery } from "@tribe/validators";
import { FEW, few, shown, sum, untold } from "./few";
import { numbers, type Page } from "./numbers";

interface Week {
  readonly week: string;
  readonly started: number;
  readonly people: readonly number[];
  readonly went_on: readonly number[];
}
interface Episode {
  readonly number: number;
  /** Its next episode could be watched at once by most who were here. */
  readonly steady: boolean;
}
const WEEKS =
  "select week::text, started, people, went_on from app.walk_weeks where drama_id = $1 order by week";
// The step to a locked episode says nothing about the episode before it, and one released this week was not there for most people.
const EPISODES = `
  select e.number, e.number <> d.free_episodes
      and coalesce(n.published_at < greatest(now() - interval '7 days', d.published_at + interval '1 day'), false) as steady
    from app.dramas d join app.episodes e on e.drama_id = d.id left join app.episodes n on n.drama_id = d.id and n.number = e.number + 1
    where d.id = $1 and e.published_at is not null order by e.number`;
const WALLS = `
  select p.after, greatest(p.since, d.published_at) as since, lead(p.since) over (order by p.nth) as until, p.finished, p.saw, p.tapped, p.opened
    from app.wall_places p join app.dramas d on d.id = p.drama_id where p.drama_id = $1 order by p.nth`;

interface Step {
  readonly number: number;
  readonly people: number | null;
  /** Of these, those who watched the next episode too, before or after. */
  readonly went_on: number | null;
  /** The group of fewer than ten people for whom `went_on` is not told: who went on, or who stayed behind. */
  readonly few: "went_on" | "stayed" | null;
}
function smallOf(further: number, stayed: number): Step["few"] {
  if (further < FEW) return "went_on";
  return few(stayed) ? "stayed" : null;
}
function stepOf(weeks: readonly Week[], number: number): Step {
  const at = (list: readonly number[]) => list[number - 1] ?? 0;
  const all = weeks.map((week) => at(week.people));
  const further = weeks.map((week) => at(week.went_on));
  const stayed = all.map((people, i) => people - (further[i] ?? 0));
  const small = smallOf(sum(further), sum(stayed));
  // Few who stayed behind in one week pass for people who went on, and the other way round.
  const told = sum(further) - untold(further) + untold(stayed);
  return {
    number,
    people: shown(sum(all) - untold(all)),
    went_on: small === null ? told : null,
    few: small,
  };
}

/** Fewer people than this name no loss. */
const ENOUGH = 100;
/** How many of a hundred stop after an episode, or 0 when nothing can be said. */
function lossAt({ people, went_on: further, few: small }: Step): number {
  if (people === null || people < ENOUGH || small === "stayed") return 0;
  return Math.round(100 - (100 * (further ?? FEW)) / people);
}
/** The episode after which the most people of a hundred stop. */
function lossOf(steps: readonly Step[], episodes: readonly Episode[]) {
  const losses = steps
    .filter((_, i) => episodes[i]?.steady === true)
    .map((step) => ({ episode: step.number, of_100: lossAt(step) }));
  const most = Math.max(0, ...losses.map((loss) => loss.of_100));
  return most > 0 ? losses.find((loss) => loss.of_100 === most) : null;
}

interface Place {
  readonly after: number;
  readonly since: Date;
  readonly until: Date | null;
  readonly finished: number;
  readonly saw: number;
  readonly tapped: number;
  readonly opened: number;
}
const hidden = ({ finished, saw, tapped, opened, ...place }: Place) => ({
  ...place,
  finished: shown(finished),
  saw: shown(saw),
  tapped: shown(tapped),
  opened: shown(opened),
});

const walk: Page<WalkQuery> = {
  schema: WalkQuery,
  async read(c: PoolClient, drama, { week = null }) {
    const { rows: weeks } = await c.query<Week>(WEEKS, [drama]);
    const { rows: episodes } = await c.query<Episode>(EPISODES, [drama]);
    const { rows: walls } = await c.query<Place>(WALLS, [drama]);
    const chosen = weeks.filter((one) => week === null || one.week === week);
    const enough = week === null || sum(chosen.map((one) => one.started)) >= FEW;
    const steps = enough ? episodes.map(({ number }) => stepOf(chosen, number)) : [];
    return {
      week,
      weeks: weeks.filter((one) => one.started >= FEW).map((one) => one.week),
      episodes: steps,
      loss: lossOf(steps, episodes),
      walls: walls.map(hidden),
    };
  },
};

interface Day {
  readonly day: string;
  readonly finished: number;
  readonly asked: number;
  readonly wishes: Readonly<Record<string, number>>;
}
const DAYS = `
  select day::text, finished, asked, wishes from app.walk_days
    where drama_id = $1 and day > (now() at time zone 'Asia/Kolkata')::date - $2::integer order by day desc`;
const interest: Page<InterestQuery> = {
  schema: InterestQuery,
  async read(c, drama, { days }) {
    const { rows } = await c.query<Day>(DAYS, [drama, days]);
    return {
      days: rows.map(({ day, finished, asked, wishes }) => ({
        day,
        finished: shown(finished),
        // Beside the episodes shown, the sum would tell how many asked for the one that is not.
        asked: Object.values(wishes).some(few) ? null : shown(asked),
        episodes: Object.entries(wishes)
          .filter(([, people]) => people >= FEW)
          .map(([number, people]) => ({
            number: Number(number),
            people,
            of_100:
              finished < FEW || people > finished ? null : Math.round((100 * people) / finished),
          })),
      })),
    };
  },
};

@Controller("api/v1/studio/dramas/:id")
export class WalkController {
  @Get("walk")
  walk(@Param("id") id: string, @Query() query: unknown, @Res() res: Response): Promise<void> {
    return numbers(res, { id, query }, walk);
  }
  @Get("interest")
  interest(@Param("id") id: string, @Query() query: unknown, @Res() res: Response): Promise<void> {
    return numbers(res, { id, query }, interest);
  }
}
