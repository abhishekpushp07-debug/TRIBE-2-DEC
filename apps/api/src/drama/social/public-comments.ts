// VD-514, VD-515: the comments everyone sees. One page is the same bytes for all and at most 10 seconds old; the
// creator's pin stands on top of the first page in both orders.
import { Controller, Get, Param, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { db } from "../../db";
import { isId } from "../shared";
import { publicJson } from "./edge";
import { type Cursor, cursor, paged } from "./input";

const RULE = { phone: 1, edge: 3 };
const PAGE = 20;
interface Shown {
  id: string;
  pinned: boolean;
  place: string;
}

const HEAD = `select not coalesce(r.closed, false) as open, coalesce(t.n, 0)::int as count
  from app.episodes e join app.dramas d on d.id = e.drama_id left join app.comment_rules r on r.drama_id = d.id
  left join app.target_counts t on t.target_id = e.id and t.metric = 'comments'
  where e.id = $1 and e.state = 'published' and not e.held and d.state = 'published' and not d.held`;

/** The public face of a comment. A deleted one keeps its place in the tree and nothing else. */
const view = (
  from: string,
  place: string,
  order: string,
) => `select c.id, c.state = 'deleted' as deleted, c.body as text,
    case when c.state = 'shown' and ch.id is not null then jsonb_build_object('name', ch.name, 'handle', h.handle) end as by,
    c.state = 'shown' and c.account_id = c.owner_id as creator, c.likes, c.replies, c.pinned, c.hearted,
    c.edited_at is not null as edited, c.created_at, (${place})::text as place
  from (${from}) c
  left join app.channels ch on ch.owner_id = c.account_id and ch.state = 'active'
  left join app.handles h on h.channel_id = ch.id and h.current
  order by ${order}`;
const AGE = "extract(epoch from c.created_at)";
const TREE =
  "c.parent_id is null and not c.pinned and (c.state = 'shown' or (c.state = 'deleted' and c.replies > 0))";
const tree = (cut: string, order: string) => `
  (select c.* from app.comments c where $2::numeric is null and c.episode_id = $1 and c.pinned)
  union all (select c.* from app.comments c where c.episode_id = $1 and ${TREE} and ($2::numeric is null or ${cut})
    order by ${order} limit ${String(PAGE)})`;
const TOP_ORDER = "c.likes desc, c.id desc";
const NEW_ORDER = "c.created_at desc, c.id desc";
const TOP = view(
  tree("(c.likes, c.id) < ($2::int, $3::uuid)", TOP_ORDER),
  "c.likes",
  `c.pinned desc, ${TOP_ORDER}`,
);
const NEWEST = view(
  tree("(c.created_at, c.id) < (to_timestamp($2::float8), $3::uuid)", NEW_ORDER),
  AGE,
  `c.pinned desc, ${NEW_ORDER}`,
);
const REPLIES = view(
  `select c.* from app.comments c where c.parent_id = $1 and c.state = 'shown'
    and ($2::numeric is null or (c.created_at, c.id) > (to_timestamp($2::float8), $3::uuid)) order by c.created_at, c.id limit ${String(PAGE)}`,
  AGE,
  "c.created_at, c.id",
);
const PARENT =
  "select from app.comments where id = $1 and parent_id is null and state in ('shown', 'deleted')";

// What a bell entry opens: the comment, or the reply together with the comment it stands under.
const ONE = view("select x.* from app.comments x where x.id = $1", AGE, "1");
const FACE_OF = `select c.episode_id, c.drama_id, c.parent_id from app.comments c join app.episodes e on e.id = c.episode_id
  where c.id = $1 and c.state = 'shown'`;
interface Spot {
  episode_id: string;
  drama_id: string;
  parent_id: string | null;
}
async function face(id: string) {
  const { rows } = await db().query<Shown>(ONE, [id]);
  return paged(rows, PAGE, (comment) => comment.id).items[0] ?? null;
}
async function spot(id: string) {
  const { rows } = await db().query<Spot>(FACE_OF, [id]);
  const [found] = rows;
  if (!found) return null;
  const { parent_id, ...where } = found;
  const own = await face(id);
  if (parent_id === null) return { ...where, comment: own, reply: null };
  return { ...where, comment: await face(parent_id), reply: own };
}

async function read(sql: string, id: string, after: Cursor) {
  const { rows } = await db().query<Shown>(sql, [id, ...after]);
  const pin = rows[0]?.pinned === true ? 1 : 0;
  return paged(rows, PAGE + pin, (comment) => comment.id);
}

@Controller("api/v1/public")
export class PublicCommentsController {
  @Get("episodes/:id/comments")
  comments(
    @Param("id") id: string,
    @Query() query: { order?: string; after?: string },
    @Res() res: Response,
  ): Promise<void> {
    return publicJson(res, RULE, async () => {
      if (!isId(id)) return null;
      const head = await db().query<{ open: boolean; count: number }>(HEAD, [id]);
      if (!head.rows[0]) return null;
      const sql = query.order === "newest" ? NEWEST : TOP;
      return { ...head.rows[0], ...(await read(sql, id, cursor(query.after))) };
    });
  }

  @Get("comments/:id")
  one(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return publicJson(res, RULE, async () => (isId(id) ? spot(id) : null));
  }

  @Get("comments/:id/replies")
  replies(
    @Param("id") id: string,
    @Query("after") after: unknown,
    @Res() res: Response,
  ): Promise<void> {
    return publicJson(res, RULE, async () => {
      const parent = isId(id) ? await db().query(PARENT, [id]) : null;
      return parent?.rowCount === 1 ? read(REPLIES, id, cursor(after)) : null;
    });
  }
}
