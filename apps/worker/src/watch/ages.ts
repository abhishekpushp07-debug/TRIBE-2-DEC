// VD-617.03: what came out in the last 28 days is also counted by the time since its release (0260), for the episode and for its
// drama. Both texts are parts of the one statement in rollup.ts, so the rule is the same: the same ten plays, the same resends
// left out, the same most time of a viewer. Here each record counts at its own moment: the one that fills the third second is the
// view, and a play that runs over an hour is in both.
const HOURS = 28 * 24;

const young = `filter (where happened < greatest(out_at, drama_out_at) + make_interval(hours => ${String(HOURS)}))`;
/** The time of a record that counts: of one whose hour of the clock was full, the part that still went in. */
export const PLAYED =
  "case when real_ms < watched_ms then played_ms * real_ms / watched_ms else played_ms end";
/** What a play keeps of its records for that, in their order. It is read here and not a second time from `fresh`: the planner then
 * takes the plays of a step for one row and counts it all again for each. */
export const MOMENTS = `
      max(out_at) as out_at, max(drama_out_at) as drama_out_at, array_agg(happened order by happened, h) ${young} as moments,
      array_agg(${PLAYED} order by happened, h) ${young} as parts, array_agg(outcome = 'finished' order by happened, h) ${young} as ends`;

const ageOf = (moment: string) => `floor(extract(epoch from happened - ${moment}) / 3600)::integer`;
/** Reads the plays in \`ranked\`. */
export const AGES = `
  told as (
    select r.on_day, r.e, r.drama_id, r.out_at, r.drama_out_at, m.happened, case when r.dur > 0 then least(86400000, r.dur * 10) else 86400000 end as most,
      (r.pos is null and m.n = 1)::integer as starts, coalesce(m.n = array_position(r.ends, true), false)::integer as ends, r.f0,
      m.played_ms, r.y0 + sum(m.played_ms) over w as so_far, count(*) filter (where m.n = array_position(r.ends, true)) over w as ended
    from ranked r, unnest(r.moments, r.parts) with ordinality m (happened, played_ms, n) where r.nth <= 10
    window w as (partition by r.on_day, r.v, r.e order by m.happened, r.play, m.n)),
  ages as (
    insert into app.age_counts as a (subject_id, hour, day, drama_id, starts, views, played_ms, finishes)
    select s.id, case when s.age < 24 then greatest(s.age, 0) else s.age / 24 * 24 end, on_day, drama_id, sum(starts),
        count(*) filter (where so_far >= 3000 and so_far - played_ms < 3000), sum(least(most, so_far) - least(most, so_far - played_ms)),
        sum(least(10, f0 + ended) - least(10, f0 + ended - ends))
      from told, lateral (values (e, ${ageOf("out_at")}), (drama_id, ${ageOf("drama_out_at")})) s (id, age)
      where s.age < ${String(HOURS)} group by 1, 2, 3, 4 order by 1, 2, 3
    on conflict (subject_id, hour, day) do update set starts = a.starts + excluded.starts, views = a.views + excluded.views,
      played_ms = a.played_ms + excluded.played_ms, finishes = a.finishes + excluded.finishes),`;
