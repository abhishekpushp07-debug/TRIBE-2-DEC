// VD-504 and VD-505: resume, history, and the viewer's word over it. Removing, clearing and pausing write a span of time that
// app.beacons() obeys, so a record that comes late from another phone brings nothing back.
import { Body, Controller, Delete, Get, Param, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { isId } from "../shared";
import { answer, Refusal } from "./answer";
import { fits, isFlag, maybe, upTo } from "./check";
import { now } from "./limit";
import { asViewer, caller } from "./ticket";

const PAGE = 30;
const HOUR = 3_600_000;
const FOREVER = "9223372036854775807";
const SPANS = { hour: HOUR, day: 24 * HOUR, all: Infinity };
type Back = keyof typeof SPANS;
const isBack = (span: string): span is Back => Object.hasOwn(SPANS, span);
/** A pause with minutes ends by itself, after a week at most. */
const WISH = { paused: isFlag, minutes: maybe(upTo(10_080, 1)) };

// The spans are read here too: a record that was being written while the viewer pressed the button stays out of sight. They are
// folded once, removals (which always begin at 0) by episode, pauses and clears into one set of times. Joined, they take minutes
// for a viewer with many removals whom the planner's statistics do not know.
const MINE = "app.watch_spans where viewer_id = $1 and kind";
const VISIBLE = `from app.watch_state w join app.episodes e on e.id = w.episode_id join app.dramas d on d.id = e.drama_id
  left join app.media_assets m on m.id = e.media_id
  where w.viewer_id = $1 and e.state = 'published' and not e.held and d.state = 'published' and not d.held
    and w.seq >= coalesce(((select jsonb_object_agg(id, until_ms) from (select unnest(episodes) as id, max(until_ms) as until_ms
      from ${MINE} = 'remove' group by 1) r) ->> w.episode_id::text)::bigint, 0)
    and not coalesce((select range_agg(int8range(from_ms, until_ms)) from ${MINE} <> 'remove' and from_ms < until_ms) @> w.seq, false)`;
const HISTORY = `select w.seq, e.id, e.number, e.season, e.title, d.id as drama, d.title as drama_title, m.duration_ms, e.number <= d.free_episodes as free,
    w.position_ms, w.finished ${VISIBLE} and (w.seq, w.episode_id) < ($2::bigint, $3::uuid) order by w.seq desc, w.episode_id desc limit ${PAGE + 1}`;
const PROGRESS = `select e.id, e.number, w.position_ms, w.finished, rank() over (order by w.seq desc, e.id) as place ${VISIBLE} and d.id = $2 order by e.number`;

/** The other columns go to the viewer as they are; the contract names them. */
interface HistoryRow {
  id: string;
  seq: string;
}
interface PlaceRow {
  id: string;
  /** "1" is the episode watched last. */
  place: string;
}
/** Answers for whoever the session or the guest ticket proves. */
const forViewer = <T>(
  req: Request,
  res: Response,
  work: (c: PoolClient, viewer: string) => Promise<T>,
) =>
  answer(res, () => {
    const who = caller(req, res);
    return asViewer(who, (c) => work(c, who.viewer));
  });

const CURSOR = /^(\d{1,16})-([0-9a-f-]{36})$/u;
function cursorOf(before: string | undefined): [string, string] {
  if (before === undefined) return [FOREVER, "ffffffff-ffff-ffff-ffff-ffffffffffff"];
  const [, seq = "", id] = CURSOR.exec(before) ?? [];
  if (!isId(id)) throw new Refusal("VALIDATION_FAILED");
  return [seq, id];
}
/** When the wished pause ends: a time, FOREVER, or null for no pause. */
function pauseUntil(body: unknown, from: number): number | string | null {
  if (!fits(body, WISH)) throw new Refusal("VALIDATION_FAILED");
  if (!body.paused) return null;
  return typeof body.minutes === "number" ? from + body.minutes * 60_000 : FOREVER;
}

interface Span {
  kind: "pause" | "clear" | "remove";
  from: number;
  until: number | string;
  episodes: string[] | null;
}
/** Writes the span, takes out what it covers, and lets go of older spans it makes needless. At most 500 stay for one viewer. */
async function cover(
  c: PoolClient,
  viewer: string,
  { kind, from, until, episodes }: Span,
): Promise<void> {
  await c.query(
    `delete from app.watch_spans where viewer_id = $1 and kind = $2 and from_ms >= $3 and until_ms <= $4 and ($5::uuid[] is null or episodes <@ $5::uuid[])`,
    [viewer, kind, from, until, episodes],
  );
  await c.query(
    "insert into app.watch_spans (viewer_id, kind, from_ms, until_ms, episodes) values ($1, $2, $3, $4, $5)",
    [viewer, kind, from, until, episodes],
  );
  await c.query(
    "delete from app.watch_spans where id in (select id from app.watch_spans where viewer_id = $1 order by until_ms desc, id desc offset 500)",
    [viewer],
  );
  if (kind === "pause") return;
  await c.query(
    "delete from app.watch_state where viewer_id = $1 and seq >= $2 and seq < $3 and ($4::uuid[] is null or episode_id = any ($4))",
    [viewer, from, until, episodes],
  );
}

/** The last hour, the last day or everything. The transaction is this viewer's (asViewer). */
export const clearHistory = (c: PoolClient, viewer: string, back: Back): Promise<void> =>
  cover(c, viewer, {
    kind: "clear",
    from: Math.max(0, now() - SPANS[back]),
    until: now() + 1,
    episodes: null,
  });

@Controller("api/v1/viewer")
export class HistoryController {
  @Get("history")
  history(
    @Req() req: Request,
    @Query("before") before: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    return forViewer(req, res, async (c, viewer) => {
      const { rows } = await c.query<HistoryRow>(HISTORY, [viewer, ...cursorOf(before)]);
      const page = rows.slice(0, PAGE);
      const last = rows.length > PAGE ? page.at(-1) : undefined;
      const items = page.map(({ seq, ...card }) => ({
        ...card,
        at: new Date(Number(seq)).toISOString(),
      }));
      return { items, next: last ? `${last.seq}-${last.id}` : null };
    });
  }

  @Get("progress")
  progress(
    @Req() req: Request,
    @Query("drama") drama: unknown,
    @Res() res: Response,
  ): Promise<void> {
    return forViewer(req, res, async (c, viewer) => {
      if (!isId(drama)) throw new Refusal("NOT_FOUND");
      const { rows } = await c.query<PlaceRow>(PROGRESS, [viewer, drama]);
      const last = rows.find(({ place }) => place === "1")?.id ?? null;
      return { episodes: rows.map(({ place: _, ...episode }) => episode), last };
    });
  }

  @Delete("history")
  clear(
    @Req() req: Request,
    @Query("span") span: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    return forViewer(req, res, async (c, viewer) => {
      const back = span ?? "all";
      if (!isBack(back)) throw new Refusal("VALIDATION_FAILED");
      await clearHistory(c, viewer, back);
    });
  }

  /** An episode, or a whole drama. An id that is neither, or that this viewer may not know, is not found. */
  @Delete("history/:id")
  remove(@Req() req: Request, @Param("id") id: string, @Res() res: Response): Promise<void> {
    return forViewer(req, res, async (c, viewer) => {
      if (!isId(id)) throw new Refusal("NOT_FOUND");
      const { rows } = await c.query<{ id: string }>(
        "select id from app.episodes where id = $2 or drama_id = $2 union select episode_id from app.watch_state where viewer_id = $1 and episode_id = $2",
        [viewer, id],
      );
      if (rows.length === 0) throw new Refusal("NOT_FOUND");
      const episodes = rows.map((row) => row.id);
      await cover(c, viewer, { kind: "remove", from: 0, until: now() + 1, episodes });
    });
  }

  /** Pause holds on every phone from this moment. */
  @Put("history/paused")
  pause(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return forViewer(req, res, async (c, viewer) => {
      const from = now();
      const until = pauseUntil(body, from);
      await c.query(
        "update app.watch_spans set until_ms = $2 where viewer_id = $1 and kind = 'pause' and until_ms > $2",
        [viewer, from],
      );
      if (until !== null) await cover(c, viewer, { kind: "pause", from, until, episodes: null });
      return {
        paused: until !== null,
        until: typeof until === "number" ? new Date(until).toISOString() : null,
      };
    });
  }
}
