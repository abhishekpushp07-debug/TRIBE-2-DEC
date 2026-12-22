// VD-601.01, .08: the Studio's home in one statement. Every table is read once for the whole channel, never once per drama.
import { CARD } from "./card";

/** The state of a drama as its creator reads it. */
export const STANDS = `case when d.state = 'removed' then 'removed' when d.held or c.stopped then 'held'
      when d.state = 'published' then 'live' else d.state end as stands`;
/** $1: the channel, or null for the caller's own. Empty when the caller may not read there. */
export const CHANNEL = `channel as materialized (
    select c.id, c.owner_id, c.held or c.state <> 'active' as stopped from app.channels c
    where c.id = coalesce($1::uuid, (select own.id from app.channels own where own.owner_id = (select app.me())))
      and app.may_studio(c.id, 'read'))`;

// A person looks at a held file within a day (VD-604.09).
const CHECKED_IN = "interval '24 hours'";
const FILE = `m.id, m.state, m.reason, m.generation, m.created_at,
      case m.state when 'review' then ceil(greatest(0, extract(epoch from m.updated_at + ${CHECKED_IN} - now()))) end as seconds_left`;
const SENT =
  "m.state not in ('ready', 'expired') and (m.state <> 'uploading' or m.expires_at > now())";
const HOME_DRAMAS = `d as materialized (
    select d.id, d.title, ${STANDS}, d.state, d.held or c.stopped as held, d.language, d.genres, d.rating, d.descriptors, d.ai_made, d.completed, d.cover_id, d.release_at
    from channel c join app.dramas d on d.channel_id = c.id),
  shut as materialized (select * from d where stands <> 'live'),
  five as materialized (
    select e.id, e.drama_id, e.number, e.media_id from app.episodes e where e.owner_id = (select owner_id from channel) and e.number <= 5),
  wanted as (
    select s.id as drama_id, n as number, e.id as episode_id, e.media_id as ready_id
      from shut s cross join generate_series(1, 5) n left join five e on e.drama_id = s.id and e.number = n
      where n = 1 or e.id is not null or not s.completed
    union all select id, null, null, cover_id from shut),
  files as materialized (
    select w.drama_id, json_agg(json_build_object('number', w.number, 'state', f.state, 'reason', f.reason,
        'percent', least(j.percent, 99), 'seconds_left', f.seconds_left)) as files
      from wanted w left join lateral (
          select ${FILE} from app.media_assets m where m.episode_id = w.episode_id and ${SENT}
          union all select ${FILE} from app.media_assets m where w.number is null and m.drama_id = w.drama_id and m.kind = 'cover' and ${SENT}
          order by created_at desc limit 1) f on true
        left join app.media_jobs j on j.asset_id = f.id and j.generation = f.generation
      where not exists (select from app.media_assets r where r.id = w.ready_id and r.state = 'ready')
      group by w.drama_id)`;
const LINES = `select coalesce(json_agg(json_build_object('id', d.id, 'title', d.title, 'state', d.state, 'held', d.held, 'stands', d.stands,
      'language', s.language, 'genres', s.genres, 'rating', s.rating, 'descriptors', s.descriptors, 'ai_made', s.ai_made,
      'rights', app.rights_given(s.id), 'files', coalesce(f.files, '[]'), 'seconds_left', ceil(extract(epoch from s.release_at - now()))) order by d.id desc), '[]')
    from d left join shut s on s.id = d.id left join files f on f.drama_id = d.id`;

export const HOME = `with ${CHANNEL}, ${HOME_DRAMAS}
  select (select id from channel) as channel, 'creator' = any (app.rules_open()) as rules,
    (select ceil(extract(epoch from l.paused_until - now()))::int from app.upload_limit() l) as paused,
    (${CARD}) as card, (${LINES}) as dramas`;
