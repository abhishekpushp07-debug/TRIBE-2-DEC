// VD-401, VD-403, VD-404, VD-423 (plan 07): where each list takes its dramas from, best first. Every one reads the view
// app.eligible_dramas, and every one but the UA16 list leaves UA16 out.
import type { Candidate } from "./spread";

export interface Row extends Candidate {
  readonly genres: readonly string[];
}
/** A query over the dramas of one language, read from its start for as long as somebody still wants more. */
export interface Source {
  readonly sql: string;
  readonly values: readonly unknown[];
}

const CARD = "e.id, e.channel_id, e.genres";
const CALM = "e.language = $1 and e.rating <> 'UA16'";
const NEWEST = "order by e.published_at desc, e.id desc";
/** Watched today or on the two days before; $2 is today in India. */
const RECENT = "r.trend > 0 and r.seen_on >= $2::date - 2";

export const FRESH = `select ${CARD} from app.eligible_dramas e where ${CALM} ${NEWEST}`;
const GROWN = `select ${CARD} from app.eligible_dramas e where e.language = $1 and e.rating = 'UA16' ${NEWEST}`;
const ranked = (
  which: string,
  by: string,
) => `select ${CARD} from app.rank_inputs r join app.eligible_dramas e on e.id = r.drama_id
  where r.language = $1 and ${which} and ${CALM} order by ${by} desc, r.drama_id`;
export const SCORED = ranked("r.score > 0", "r.score");
const TRENDING = ranked(RECENT, "r.trend");
const others = (which: string) => `select ${CARD} from app.eligible_dramas e where ${CALM}
  and not exists (select from app.rank_inputs r where r.drama_id = e.id and ${which}) ${NEWEST}`;
const UNSCORED = others("r.score > 0");
const QUIET = others(RECENT);

/** Finished, with every planned episode out and none in the making. */
const COMPLETE = `select ${CARD} from app.eligible_dramas e join app.dramas d on d.id = e.id left join app.rank_inputs r on r.drama_id = e.id
  where ${CALM} and d.completed
    and coalesce(d.planned_episodes, 1) <= (select count(*) from app.episodes o where o.drama_id = d.id and o.state = 'published' and not o.held)
    and not exists (select from app.episodes n where n.drama_id = d.id and n.state in ('draft', 'scheduled'))
  order by r.score desc nulls last, e.published_at desc, e.id desc`;

export const complete = (language: string): Source[] => [{ sql: COMPLETE, values: [language] }];
export const fresh = (language: string): Source[] => [{ sql: FRESH, values: [language] }];
export const grown = (language: string): Source[] => [{ sql: GROWN, values: [language] }];
/** What people watched, by the formula; then what nobody has watched yet, the newest first. */
export const scored = (language: string): Source[] => [
  { sql: SCORED, values: [language] },
  { sql: UNSCORED, values: [language] },
];
export const trending = (language: string, today: string): Source[] => [
  { sql: TRENDING, values: [language, today] },
  { sql: QUIET, values: [language, today] },
];

/**
 * The trial pools of all languages in one read: dramas of the last four weeks with under 500 shows, five of a channel at a
 * time, the oldest first. A file that an earlier, released drama already used had its trial.
 */
export const POOLS = `
  select language, array_agg(id order by published_at, id) as dramas from (
    select *, row_number() over (partition by language order by published_at, id) as place from (
      select e.id, e.language, e.published_at, row_number() over (partition by e.channel_id order by e.published_at, e.id) as turn
      from app.eligible_dramas e join app.media_assets m on m.id = e.media_id
      left join app.rank_inputs r on r.drama_id = e.id
      where e.rating <> 'UA16' and e.published_at > $1::timestamptz - interval '28 days' and coalesce(r.shows_28, 0) < 500
        and not exists (select from app.media_assets o join app.dramas f on f.id = o.drama_id and f.published_at is not null
          where o.sha256 = m.sha256 and o.kind = 'episode' and o.drama_id <> e.id and o.created_at < m.created_at)) t
    where turn <= 5) p
  where place <= $2 group by language`;
