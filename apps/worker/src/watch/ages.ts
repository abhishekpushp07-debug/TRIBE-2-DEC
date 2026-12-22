// VD-617.03: what came out in the last 28 days is also counted by the time since its release (0260), for the episode and for its
// drama. The text is a part of the one statement in rollup.ts and reads its steps `fresh` and `ranked`, so the rule is the same:
// the same ten plays, the same resends left out, the same most time of a viewer. Here each record counts at its own moment: the
// one that fills the third second is the view, and a play that runs over an hour is in both.
const HOURS = 28 * 24;
const ageOf = (moment: string) => `floor(extract(epoch from happened - ${moment}) / 3600)::integer`;

export const AGES = `
  told as (
    select f.on_day, f.v, f.e, f.drama_id, f.out_at, f.drama_out_at, f.happened, f.h, f.played_ms, f.y0, f.f0,
      case when f.dur > 0 then least(86400000, f.dur * 10) else 86400000 end as most,
      f.pos is null and row_number() over (partition by f.on_day, f.v, f.e, f.play order by f.happened, f.h) = 1 as begins,
      f.outcome = 'finished' and row_number() over (partition by f.on_day, f.v, f.e, f.play, f.outcome order by f.happened, f.h) = 1 as ends
    from fresh f join ranked r using (on_day, v, e, play)
    where r.nth <= 10 and f.happened < greatest(f.out_at, f.drama_out_at) + make_interval(hours => ${String(HOURS)})),
  added as (
    select on_day, e, drama_id, out_at, drama_out_at, happened, begins::integer as starts,
      (y0 + sum(played_ms) over w >= 3000 and y0 + sum(played_ms) over w - played_ms < 3000)::integer as views,
      least(most, y0 + sum(played_ms) over w) - least(most, y0 + sum(played_ms) over w - played_ms) as played,
      least(10, f0 + count(*) filter (where ends) over w) - least(10, f0 + count(*) filter (where ends) over w - ends::integer) as finishes
    from told window w as (partition by on_day, v, e order by happened, h)),
  ages as (
    insert into app.age_counts as a (subject_id, hour, day, drama_id, starts, views, played_ms, finishes)
    select s.id, case when s.age < 24 then greatest(s.age, 0) else s.age / 24 * 24 end, on_day, drama_id, sum(starts), sum(views), sum(played), sum(finishes)
      from added, lateral (values (e, ${ageOf("out_at")}), (drama_id, ${ageOf("drama_out_at")})) s (id, age)
      where s.age < ${String(HOURS)} group by 1, 2, 3, 4 order by 1, 2, 3
    on conflict (subject_id, hour, day) do update set starts = a.starts + excluded.starts, views = a.views + excluded.views,
      played_ms = a.played_ms + excluded.played_ms, finishes = a.finishes + excluded.finishes),`;
