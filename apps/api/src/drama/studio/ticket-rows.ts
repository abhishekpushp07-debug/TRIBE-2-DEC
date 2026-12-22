// What a creator sees of the questions to our staff. Row security asks app.may_studio for each ticket, its lines and its files.
import type { PoolClient } from "pg";
import { mayStudio } from "./rights";

const CARD = `t.id, t.number::integer as number, t.reason, t.language, t.state, t.opened_at as "openedAt", t.due_at as "dueAt",
  t.drama_id as "dramaId", d.title as drama, t.episode_id as "episodeId", e.number as episode`;
const FROM =
  "from app.tickets t left join app.dramas d on d.id = t.drama_id left join app.episodes e on e.id = t.episode_id";
/** What waits for our answer first, the nearest due time on top; then what is answered, the newest on top. */
const LIST = `select ${CARD} ${FROM} where t.channel_id = $1
  order by t.state = 'open' desc, case t.state when 'open' then t.due_at end, t.opened_at desc, t.id limit 100`;
const ONE = `select ${CARD}, app.ticket_talk(t.id) as lines,
    (select coalesce(json_agg(json_build_object('id', f.id, 'kind', case when f.type like 'image/%' then 'picture' else 'clip' end, 'state', f.state, 'reason', f.reason)
      order by f.id), '[]') from app.ticket_files f where f.ticket_id = t.id) as files
  ${FROM} where t.id = $1`;

interface Card {
  id: string;
  number: number;
  reason: string;
  language: string;
  state: string;
  openedAt: Date;
  dueAt: Date;
  dramaId: string | null;
  drama: string | null;
  episodeId: string | null;
  episode: number | null;
}
interface Line {
  from: "creator" | "staff";
  language: string;
  text: string;
  at: string;
}
interface Ticket extends Card {
  lines: Line[];
  files: { id: string; kind: "picture" | "clip"; state: string; reason: string | null }[];
}

/** Null: the caller has no such channel. */
export const ticketsOf = async (c: PoolClient, channel: string): Promise<Card[] | null> =>
  (await mayStudio(c, channel, "notices")) ? (await c.query<Card>(LIST, [channel])).rows : null;
/** Null: no such ticket for the caller. */
export const readTicket = async (c: PoolClient, id: string): Promise<Ticket | null> =>
  (await c.query<Ticket>(ONE, [id])).rows[0] ?? null;
