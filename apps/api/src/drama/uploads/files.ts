// VD-220. The videos of one episode for its creator: which is live, which waits for a yes, which can still come back, and who
// changed it when and why. Viewers see nothing of this but a note its creator wrote.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { pathId, perform, Refused, signed } from "../catalogue/reply";
import { openDrama } from "../catalogue/rows";
import { mayStudio } from "../studio/rights";
import { REASONS, type Said } from "./files-texts";

/** The newest first; a creator who changes an episode more often than this looks at the end of a long story. */
const SHOWN = 50;
interface File {
  id: string;
  state: string;
  reason: string | null;
  note: string | null;
  duration_ms: number | null;
  created_at: Date;
  /** What a tap on it does: say yes to a video that waits, or bring one back that was live. Null: no such button. */
  offer: "use" | "back" | null;
  /** The last moment for the way back. */
  until: Date | null;
}
const FILES = `select m.id, m.state, m.reason, m.note, m.duration_ms, m.created_at, m.id is not distinct from e.media_id as live,
    can.offer, case can.offer when 'back' then m.replaced_at + interval '7 days' end as until
  from app.episodes e join app.media_assets m on m.episode_id = e.id
  cross join lateral (select case when m.id is not distinct from e.media_id or app.video_refusal(m.id) is not null then null
    when m.replaced_at is null then 'use' else 'back' end as offer) can
  where e.id = $1 order by m.created_at desc, m.id desc limit ${SHOWN}`;

interface Change {
  at: Date;
  by: { id: string; name: string | null } | null;
  why: keyof typeof REASONS;
  note: string | null;
}
const CHANGES = `select r.created_at as at, case when r.back then 'back' else coalesce(m.why, 'early') end as why, m.note,
    case when r.by_id is not null then json_build_object('id', r.by_id, 'name', (select c.name from app.channels c where c.owner_id = r.by_id)) end as by
  from app.replacements r join app.media_assets m on m.id = r.media_id
  where r.episode_id = $1 order by r.id desc limit ${SHOWN}`;

interface Shown {
  files: File[];
  changes: (Omit<Change, "why"> & { reason: Said })[];
}
/** What is not there for somebody is answered like what does not exist; a role that does not reach this far is told so. */
async function may(c: PoolClient, channel: string | undefined, wanted: string): Promise<void> {
  if (channel === undefined || !(await mayStudio(c, channel, "read")))
    throw new Refused("NOT_FOUND");
  if (!(await mayStudio(c, channel, wanted))) throw new Refused("FORBIDDEN");
}

async function files(c: PoolClient, episode: string): Promise<Shown> {
  const found = await c.query<{ channel: string }>(
    "select d.channel_id as channel from app.episodes e join app.dramas d on d.id = e.drama_id where e.id = $1",
    [episode],
  );
  await may(c, found.rows[0]?.channel, "read");
  const { rows } = await c.query<Change>(CHANGES, [episode]);
  return {
    files: (await c.query<File>(FILES, [episode])).rows,
    changes: rows.map(({ why, ...change }) => ({ ...change, reason: REASONS[why] })),
  };
}

interface Place {
  channel: string;
  drama: string;
  episode: string;
}
/** The database decides whether this video may take the place (0168); here its drama is locked first, as in every other change. */
async function use(c: PoolClient, id: string): Promise<string> {
  const { rows } = await c.query<Place>(
    `select d.channel_id as channel, d.id as drama, m.episode_id as episode
     from app.media_assets m join app.dramas d on d.id = m.drama_id where m.id = $1 and m.episode_id is not null`,
    [id],
  );
  await may(c, rows[0]?.channel, "release");
  const { drama = "", episode = "" } = rows[0] ?? {};
  await openDrama(c, drama);
  const sql = "update app.episodes set media_id = $2, updated_at = now() where id = $1";
  await c.query(sql, [episode, id]);
  return episode;
}

@Controller("api/v1")
export class FilesController {
  @Get("episodes/:id/files")
  list(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const id = pathId(req);
      res.json(await withActor(db(), me.ctx, (c) => files(c, id)));
    });
  }

  @Post("uploads/:id/use")
  use(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, (me) => {
      const id = pathId(req);
      return perform(req, res, {
        me,
        operation: "episode.use",
        body: { id },
        effect: async (c) => ({ status: 200, ref: { id: await use(c, id) } }),
        render: (c, ref) => files(c, ref.id ?? ""),
      });
    });
  }
}
