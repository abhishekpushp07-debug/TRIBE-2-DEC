// VD-220. The videos of one episode for its creator: which is live, which waits for a yes, which can still come back, and who
// changed it when and why. Viewers see nothing of this but a note its creator wrote.
import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import { list, object, operation, orNull, str, time } from "../catalogue/operation";
import { pathId, perform, Refused, signed } from "../catalogue/reply";
import { openDrama } from "../catalogue/rows";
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
  where e.id = $1 and e.owner_id = (select app.me()) order by m.created_at desc, m.id desc limit ${SHOWN}`;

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
async function files(c: PoolClient, episode: string): Promise<Shown> {
  const own = await c.query(
    "select from app.episodes where id = $1 and owner_id = (select app.me())",
    [episode],
  );
  if (own.rowCount === 0) throw new Refused("NOT_FOUND");
  const found = await c.query<File>(FILES, [episode]);
  const { rows } = await c.query<Change>(CHANGES, [episode]);
  return {
    files: found.rows,
    changes: rows.map(({ why, ...change }) => ({ ...change, reason: REASONS[why] })),
  };
}

/** The database decides whether this video may take the place (0168); here its drama is locked first, as in every other change. */
async function use(c: PoolClient, id: string): Promise<string> {
  const { rows } = await c.query<{ drama_id: string; episode_id: string }>(
    "select drama_id, episode_id from app.media_assets where id = $1 and owner_id = (select app.me()) and episode_id is not null",
    [id],
  );
  const [file] = rows;
  if (!file) throw new Refused("NOT_FOUND");
  await openDrama(c, file.drama_id);
  await c.query("update app.episodes set media_id = $2, updated_at = now() where id = $1", [
    file.episode_id,
    id,
  ]);
  return file.episode_id;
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

const SAID = object({ en: str, hi: str });
const FILE = object({
  id: str,
  state: str,
  reason: orNull(str),
  note: orNull(str),
  duration_ms: orNull({ type: "integer" }),
  created_at: time,
  live: { type: "boolean" },
  offer: { ...orNull(str), enum: ["use", "back", null] },
  until: orNull(time),
});
const CHANGE = object({
  at: time,
  by: orNull(object({ id: str, name: orNull(str) })),
  note: orNull(str),
  reason: SAID,
});
const VIDEOS = object({ files: list(FILE), changes: list(CHANGE) });

export const fileOperations = [
  operation("get", "/api/v1/episodes/{id}/files", {
    id: "listEpisodeFiles",
    summary: "The videos of my episode, what each can still do, and who changed it when and why",
    ok: VIDEOS,
    refuses: ["NOT_FOUND"],
  }),
  operation("post", "/api/v1/uploads/{id}/use", {
    id: "useUpload",
    summary: "Yes to a new video that waits, or back to one that was live in the last seven days",
    ok: VIDEOS,
    refuses: ["NOT_FOUND", "REMOVED_BY_PLATFORM", "CHANNEL_SUSPENDED", "VIDEO_NOT_READY", "GONE"],
  }),
];
