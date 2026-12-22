-- VD-413.04, .05, .07, .10 and .19 · The search on a million dramas. A text has several ways to match, from the closest to
-- the widest (0043), and a page holds the best of each in turn. What thousands of titles hold is met soon on the way down
-- the ranks; what is rare is looked up in the text index, and all its rows are ranked. The best 300 rows tell which it is.

create index search_channels_watched_idx on app.search_channels (watched desc, channel_id);
-- Whoever saves a title files its words at once: every search would read through the ones that wait to be filed.
alter index app.search_dramas_words_idx set (fastupdate = off);
alter index app.search_channels_words_idx set (fastupdate = off);

-- The rows after a place in one of the four orders, the best first, and the rows that hold p_want. Both are unfolded into the
-- statement that asks, and what belongs to another order is never run.
create function app.search_down(p_sort text, p_rank bigint, p_id uuid, p_rows integer) returns table (id uuid, rank bigint, words tsvector, adult boolean) language sql stable as $$
  select * from (
    (select s.drama_id, s.quality, s.words, s.adult from app.search_dramas s where p_sort = 'quality' and s.quality = p_rank and s.drama_id > p_id order by s.quality desc, s.drama_id limit p_rows) union all
    (select s.drama_id, s.quality, s.words, s.adult from app.search_dramas s where p_sort = 'quality' and s.quality < p_rank order by s.quality desc, s.drama_id limit p_rows) union all
    (select s.drama_id, s.watched, s.words, s.adult from app.search_dramas s where p_sort = 'watched' and s.watched = p_rank and s.drama_id > p_id order by s.watched desc, s.drama_id limit p_rows) union all
    (select s.drama_id, s.watched, s.words, s.adult from app.search_dramas s where p_sort = 'watched' and s.watched < p_rank order by s.watched desc, s.drama_id limit p_rows) union all
    (select s.drama_id, s.released, s.words, s.adult from app.search_dramas s where p_sort = 'released' and s.released = p_rank and s.drama_id > p_id order by s.released desc, s.drama_id limit p_rows) union all
    (select s.drama_id, s.released, s.words, s.adult from app.search_dramas s where p_sort = 'released' and s.released < p_rank order by s.released desc, s.drama_id limit p_rows) union all
    (select s.channel_id, s.watched, s.words, false from app.search_channels s where p_sort = 'channels' and s.watched = p_rank and s.channel_id > p_id order by s.watched desc, s.channel_id limit p_rows) union all
    (select s.channel_id, s.watched, s.words, false from app.search_channels s where p_sort = 'channels' and s.watched < p_rank order by s.watched desc, s.channel_id limit p_rows)) x (id, rank, words, adult)
  order by x.rank desc, x.id limit p_rows $$;
create function app.search_look(p_sort text, p_want tsquery, p_rows integer) returns table (id uuid, rank bigint, words tsvector, adult boolean) language sql stable as $$
  (select s.drama_id, case p_sort when 'quality' then s.quality when 'watched' then s.watched else s.released end, s.words, s.adult
    from app.search_dramas s where p_sort <> 'channels' and s.words @@ p_want limit p_rows) union all
  (select s.channel_id, s.watched, s.words, false from app.search_channels s where p_sort = 'channels' and s.words @@ p_want limit p_rows) $$;

-- The best p_limit rows of one way to match, after a place in its order: on the way down first when it is common, else by a
-- look into the index, and all the way down only when more than 5,000 rows match, which is soon enough again.
create or replace function app.search_scan(p_want tsquery, p_not tsquery, p_sort text, p_adult boolean, p_rank bigint, p_id uuid, p_limit integer, p_common boolean)
returns table (drama_id uuid, rank bigint) language plpgsql stable set search_path = '' as $$
declare
  c_most constant integer := 5000;
  v_rank constant bigint := coalesce(p_rank, 9223372036854775807); v_id constant uuid := coalesce(p_id, '00000000-0000-0000-0000-000000000000');
  v_down integer := case when p_want is null then null::integer when p_common then 2 * c_most else 0 end;
  v_ids uuid[]; v_ranks bigint[]; v_hits integer;
begin
  loop
    select array_agg(x.id), array_agg(x.rank) into v_ids, v_ranks from (select d.id, d.rank from app.search_down(p_sort, v_rank, v_id, v_down) d
      where (p_want is null or d.words @@ p_want) and (p_not is null or not d.words @@ p_not) and (p_adult or not d.adult) limit p_limit) x;
    exit when v_down is null or cardinality(v_ids) = p_limit;
    with hits as materialized (select * from app.search_look(p_sort, p_want, c_most + 1)),
      best as (select h.id, h.rank from hits h where (p_not is null or not h.words @@ p_not) and (p_adult or not h.adult) and (h.rank < v_rank or (h.rank = v_rank and h.id > v_id)) order by h.rank desc, h.id limit p_limit)
    select (select count(*) from hits), array_agg(b.id), array_agg(b.rank) into v_hits, v_ids, v_ranks from best b;
    exit when v_hits <= c_most;
    v_down := null;
  end loop;
  return query select * from unnest(v_ids, v_ranks);
end $$;

-- One page of the ways to match after a place in them; a row stands under the first way it fits. When no way is common, one
-- look finds the rows of all of them. The index is slow to gather a start of a word that many words have (p_begun, the last
-- one typed), so where the words before it (p_rest) are ten times rarer it is asked for those, and the start is read in their rows.
create function app.search_best(p_steps tsquery[], p_rest tsquery, p_begun tsquery, p_facets tsquery, p_sort text, p_adult boolean, p_step integer, p_rank bigint, p_id uuid, p_limit integer)
returns table (id uuid, step integer, rank bigint) language plpgsql stable set search_path = '' set plan_cache_mode = force_generic_plan as $$
declare
  c_few constant integer := 2000;
  v_last constant integer := cardinality(p_steps); v_rest constant tsquery := coalesce(p_rest && p_facets, p_rest);
  v_steps tsquery[] := case when p_facets is null then p_steps else array(select coalesce(q.q && p_facets, p_facets) from unnest(p_steps) with ordinality q (q, n) order by q.n) end;
  v_seen integer[]; v_by_rest boolean; v_any tsquery; v_not tsquery; v_hits integer; v_ids uuid[]; v_at integer[]; v_ranks bigint[]; v_rows integer := 0; v_more integer;
begin
  if v_last = 0 then return; end if;
  with top as materialized (select d.words from app.search_down(p_sort, 9223372036854775807, '00000000-0000-0000-0000-000000000000', 300) d)
  select array(select (select count(*) from top t where t.words @@ q.q) from unnest(v_steps || array[v_rest, p_begun]) with ordinality q (q, n) order by q.n) into v_seen;
  v_by_rest := v_rest is not null and v_seen[v_last + 2] > 10 * v_seen[v_last + 1];
  if 0 = all (v_seen[:v_last]) and v_steps[v_last] is not null and (v_by_rest or v_seen[v_last + 2] < 3) then
    select string_agg('(' || q::text || ')', ' | ')::tsquery into v_any from unnest(case when v_by_rest then v_steps[:v_last - 4] || v_rest else v_steps end) q;
    with hits as materialized (select * from app.search_look(p_sort, v_any, c_few + 1)),
      placed as (select h.id, h.rank, (select min(q.n)::integer from unnest(v_steps) with ordinality q (q, n) where h.words @@ q.q) as step
        from hits h where (p_adult or not h.adult) and (select count(*) from hits) <= c_few),
      best as (select * from placed p where p.step > p_step or (p.step = p_step and (p.rank < p_rank or (p.rank = p_rank and p.id > p_id))) order by p.step, p.rank desc, p.id limit p_limit)
    select (select count(*) from hits), array_agg(b.id), array_agg(b.step), array_agg(b.rank) into v_hits, v_ids, v_at, v_ranks from best b;
    if v_hits <= c_few then return query select * from unnest(v_ids, v_at, v_ranks); return; end if;
  end if;
  for i in 1 .. v_last loop
    if i >= p_step then
      if i = v_last and v_by_rest then v_not := v_not || !!v_steps[i]; v_steps[i] := v_rest; end if;
      return query select s.drama_id, i, s.rank from app.search_scan(v_steps[i], v_not, p_sort, p_adult, case when i = p_step then p_rank end, case when i = p_step then p_id end, p_limit - v_rows, v_seen[i] > 0) s;
      get diagnostics v_more = row_count;
      v_rows := v_rows + v_more;
      exit when v_rows >= p_limit;
    end if;
    v_not := coalesce(v_not || p_steps[i], p_steps[i]);
  end loop;
end $$;

-- A login may set the likeness of pg_trgm once its library is loaded, which its first use does.
select public.similarity('', '');
-- One search (0043). Near words are asked only when fewer than five dramas hold what was typed, and none of them has all of it
-- in its names: then it is no slip.
create or replace function app.search_find(p_steps tsquery[], p_facets tsquery, p_sort text, p_adult boolean, p_step integer, p_rank bigint, p_id uuid, p_limit integer,
  p_sound text default '', p_words text[] default '{}', p_slips text[] default '{}', p_each tsquery[] default '{}')
returns table (drama_id uuid, step integer, rank bigint, said text[], episodes integer, length_ms bigint) language plpgsql stable security definer rows 21
set search_path = '' set enable_seqscan = off set jit = off set pg_trgm.similarity_threshold = 0.25 as $$
declare
  v_last constant integer := cardinality(p_steps); v_word constant text := p_words[cardinality(p_words)];
  v_rest tsquery; v_any tsquery; v_ids uuid[] := '{}'; v_at integer[]; v_ranks bigint[];
begin
  if p_step <= v_last then
    select string_agg('(' || q::text || ')', ' & ')::tsquery into v_rest from unnest(p_each[:cardinality(p_each) - 1]) q;
    select coalesce(array_agg(b.id), '{}'), array_agg(b.step), array_agg(b.rank) into v_ids, v_at, v_ranks
      from app.search_best(p_steps, v_rest, app.lexeme(v_word, true) || app.lexeme('*' || v_word, true), p_facets, p_sort, p_adult, p_step, p_rank, p_id, p_limit) b;
    return query select d.drama_id, f.step, f.rank, null::text[], d.episodes, d.length_ms from unnest(v_ids, v_at, v_ranks) with ordinality f (id, step, rank, place)
      join app.search_dramas d on d.drama_id = f.id order by f.place;
  end if;
  if cardinality(p_slips) = 0 or p_step between 1 and v_last or cardinality(v_ids) >= 5 or v_at[1] <= v_last - 4
    or exists (select from app.search_dramas d where d.drama_id = any (v_ids) and d.words @@ p_steps[v_last - 2]) then return; end if;
  select string_agg('(' || q::text || ')', ' | ')::tsquery into v_any from unnest(p_steps) q;
  return query select d.drama_id, v_last + 1, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, false, p_rank, p_id, p_limit - cardinality(v_ids), p_sound, p_words, p_slips, p_each) with ordinality n (id, rank, said, place)
    join app.search_dramas d on d.drama_id = n.id order by n.place;
  if found or cardinality(v_ids) > 0 or p_step > 0 then return; end if;
  return query select d.drama_id, v_last + 2, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, true, null, null, 1, p_sound, p_words, p_slips, p_each) n join app.search_dramas d on d.drama_id = n.drama_id;
end $$;
create or replace function app.search_find_channels(p_steps tsquery[], p_step integer, p_rank bigint, p_id uuid, p_limit integer)
returns table (channel_id uuid, step integer, rank bigint) language sql stable security definer rows 3 set search_path = '' set enable_seqscan = off set jit = off as $$
  select * from app.search_best(p_steps, null, null, null, 'channels', true, coalesce(p_step, 0), p_rank, p_id, p_limit) $$;
revoke all on function app.search_down(text, bigint, uuid, integer), app.search_look(text, tsquery, integer),
  app.search_best(tsquery[], tsquery, tsquery, tsquery, text, boolean, integer, bigint, uuid, integer) from public;
