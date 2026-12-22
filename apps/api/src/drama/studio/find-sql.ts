// VD-601.13: the channel's dramas and episodes by title or number, with what each has gathered, in one statement.
import { CHANNEL, STANDS } from "./home-sql";

const bare = (text: string) => `translate(${text}, 'aeiou', '')`;
/** Each word of the array begins a word of the key, or is one but for its vowels: chunri is typed chunari too. */
const has = (key: string, words: string) =>
  `not exists (select from unnest(${words}::text[]) w where position(' ' || w in ' ' || ${key}) = 0
      and position(' ' || ${bare("w")} || ' ' in ' ' || ${bare(key)} || ' ') = 0)`;
// The best place first: the title itself, then the number of an episode in a drama with exactly this title, then titles that begin so.
const near = (key: string) =>
  `case when ${key} = $2 then 0 when starts_with(${key}, $2) then 2 else 3 end`;
/** What the episodes have, for each of them and added up for their drama. */
const both = (value: string, from: string) =>
  `(select coalesce(x.episode_id, x.drama_id) as id, sum(${value}) as n from ${from} x
      where x.drama_id in (select drama_id from hits) group by grouping sets ((x.episode_id), (x.drama_id)))`;
const COMMENTS = `(select e.id as episode_id, e.drama_id, t.n from app.episodes e join app.target_counts t on t.target_id = e.id and t.metric = 'comments')`;

/** Rows of one page; one more is read to know whether another follows. */
export const PAGE = 50;
/** $2 the query as a key, $3 its words; $4 and $5 the same without $6, the number of an episode; $7 state, $8 sort, $9 rows before. */
export const FIND = `with ${CHANNEL},
  d as materialized (select d.id, d.title, d.title_key, d.created_at, ${STANDS} from channel c join app.dramas d on d.channel_id = c.id),
  found as (
    select 'drama' as kind, d.id, d.id as drama_id, null::int as number, d.title, d.title as drama, d.stands as state, d.created_at, ${near("d.title_key")} as place
      from d where ${has("d.title_key", "$3")}
    union all
    select 'episode', e.id, e.drama_id, e.number, e.title, d.title,
        case when 'removed' in (e.state, d.stands) then 'removed' when e.held or d.stands = 'held' then 'held' when e.state <> 'published' then e.state else d.stands end,
        e.created_at, case when e.number = $6 and d.title_key = $4 then 1 else ${near("e.title_key")} end
      from d join app.episodes e on e.drama_id = d.id
      where ${has("e.title_key", "$3")} or e.number = $6 and ${has("d.title_key || ' ' || e.title_key", "$5")}),
  hits as materialized (select * from found where $7::text is null or state = $7),
  views as ${both("x.views", "app.episode_days")}, said as ${both("x.n", COMMENTS)},
  page as (
    select h.*, coalesce(v.n, 0) as views, coalesce(s.n, 0) as comments from hits h left join views v using (id) left join said s using (id)
    order by h.place, case $8 when 'views' then coalesce(v.n, 0) when 'comments' then coalesce(s.n, 0) end desc, h.created_at desc, h.id desc
    limit ${String(PAGE + 1)} offset $9)
  select (select id from channel) as channel, (select coalesce(json_agg(json_build_object('kind', kind, 'id', id, 'drama_id', drama_id, 'number', number,
      'title', title, 'drama', drama, 'state', state, 'views', views, 'comments', comments, 'created_at', created_at)), '[]') from page) as items`;
