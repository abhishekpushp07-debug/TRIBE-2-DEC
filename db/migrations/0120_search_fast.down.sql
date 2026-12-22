-- The functions as 0043 made them. The first line loads the library whose setting the search changes.
select public.similarity('', '');
create or replace function app.search_scan(p_want tsquery, p_not tsquery, p_sort text, p_adult boolean, p_rank bigint, p_id uuid, p_limit integer, p_common boolean)
returns table (drama_id uuid, rank bigint) language plpgsql stable set search_path = '' as $$
declare
  v_down constant text := format('select array_agg(y.drama_id), array_agg(y.rank) from (select x.drama_id, x.rank
      from (select s.drama_id, s.%1$I as rank, s.words, s.adult from app.search_dramas s where $4 is null or s.%1$I <= $4 order by s.%1$I desc, s.drama_id limit $7) x
      where ($1 is null or x.words @@ $1) and ($2 is null or not x.words @@ $2) and ($3 or not x.adult) and ($4 is null or x.rank < $4 or x.drama_id > $5)
      order by x.rank desc, x.drama_id limit $6) y', p_sort);
  v_found constant text := format('with hits as materialized (select s.drama_id, s.%1$I as rank, s.words, s.adult from app.search_dramas s where s.words @@ $1 limit 3001),
      best as (select h.drama_id, h.rank from hits h where ($2 is null or not h.words @@ $2) and ($3 or not h.adult)
        and ($4 is null or h.rank < $4 or (h.rank = $4 and h.drama_id > $5)) order by h.rank desc, h.drama_id limit $6)
      select (select array_agg(b.drama_id) from best b), (select array_agg(b.rank) from best b), (select count(*) from hits)', p_sort);
  v_ids uuid[]; v_ranks bigint[]; v_hits integer;
begin
  if p_common or p_want is null then
    execute v_down into v_ids, v_ranks using p_want, p_not, p_adult, p_rank, p_id, p_limit, case when p_want is not null then 1000 end;
    if p_want is null or cardinality(v_ids) = p_limit then return query select * from unnest(v_ids, v_ranks); return; end if;
  end if;
  execute v_found into v_ids, v_ranks, v_hits using p_want, p_not, p_adult, p_rank, p_id, p_limit;
  if v_hits > 3000 then execute v_down into v_ids, v_ranks using p_want, p_not, p_adult, p_rank, p_id, p_limit, null::integer; end if;
  return query select * from unnest(v_ids, v_ranks);
end $$;
create or replace function app.search_find(p_steps tsquery[], p_facets tsquery, p_sort text, p_adult boolean, p_step integer, p_rank bigint, p_id uuid, p_limit integer,
  p_sound text default '', p_words text[] default '{}', p_slips text[] default '{}', p_each tsquery[] default '{}')
returns table (drama_id uuid, step integer, rank bigint, said text[], episodes integer, length_ms bigint) language plpgsql stable security definer rows 21
set search_path = '' set enable_seqscan = off set jit = off set pg_trgm.similarity_threshold = 0.25 as $$
declare
  v_last constant integer := cardinality(p_steps);
  v_any tsquery; v_want tsquery; v_not tsquery; v_ids uuid[] := '{}'; v_steps integer[] := '{}'; v_ranks bigint[] := '{}'; v_more uuid[]; v_more_ranks bigint[]; v_hits integer := 1001; i integer;
begin
  select string_agg('(' || q::text || ')', ' | ')::tsquery into v_any from unnest(p_steps) q;
  if v_any is not null and p_step <= v_last then
    v_want := case when p_facets is null then v_any else v_any && p_facets end;
    with hits as materialized (
      select s.drama_id, s.words, s.adult, case p_sort when 'quality' then s.quality when 'released' then s.released else s.watched end as rank
      from app.search_dramas s where s.words @@ v_want limit 1001
    ), placed as materialized (
      select h.drama_id, h.rank, (select min(n) from generate_subscripts(p_steps, 1) n where h.words @@ p_steps[n]) as step
      from hits h where (p_adult or not h.adult) and (select count(*) from hits) <= 1000
    ), best as (
      select p.drama_id, p.step, p.rank from placed p where p.step > p_step or (p.step = p_step and (p.rank < p_rank or (p.rank = p_rank and p.drama_id > p_id)))
      order by p.step, p.rank desc, p.drama_id limit p_limit)
    select (select count(*) from hits), coalesce(array_agg(b.drama_id), '{}'), coalesce(array_agg(b.step), '{}'), coalesce(array_agg(b.rank), '{}') into v_hits, v_ids, v_steps, v_ranks from best b;
  end if;
  if v_hits > 1000 then
    for i in 1 .. v_last loop
      if i >= p_step then
        select coalesce(array_agg(s.drama_id), '{}'), coalesce(array_agg(s.rank), '{}') into v_more, v_more_ranks
          from app.search_scan(case when p_steps[i] is null then p_facets when p_facets is null then p_steps[i] else p_steps[i] && p_facets end, v_not, p_sort, p_adult,
            case when i = p_step then p_rank end, case when i = p_step then p_id end, p_limit - cardinality(v_ids), i >= 4 or p_sort <> 'quality' or p_steps[i] is null) s;
        v_ids := v_ids || v_more; v_ranks := v_ranks || v_more_ranks; v_steps := v_steps || array_fill(i, array[cardinality(v_more)]);
        exit when cardinality(v_ids) >= p_limit;
      end if;
      v_not := coalesce(v_not || p_steps[i], p_steps[i]);
    end loop;
  end if;
  return query select d.drama_id, f.step, f.rank, null::text[], d.episodes, d.length_ms from unnest(v_ids, v_steps, v_ranks) with ordinality f (id, step, rank, place)
    join app.search_dramas d on d.drama_id = f.id order by f.place;
  -- A text that is a whole name of a drama is no slip: only the last four steps ask for a start or for words of it.
  if cardinality(p_slips) = 0 or (p_step between 1 and v_last) or cardinality(v_ids) >= 5 or v_steps[1] <= v_last - 4 then return; end if;
  return query select d.drama_id, v_last + 1, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, false, p_rank, p_id, p_limit - cardinality(v_ids), p_sound, p_words, p_slips, p_each) with ordinality n (id, rank, said, place)
    join app.search_dramas d on d.drama_id = n.id order by n.place;
  if found or cardinality(v_ids) > 0 or p_step > 0 then return; end if;
  return query select d.drama_id, v_last + 2, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, true, null, null, 1, p_sound, p_words, p_slips, p_each) n join app.search_dramas d on d.drama_id = n.drama_id;
end $$;
create or replace function app.search_find_channels(p_steps tsquery[], p_step integer, p_rank bigint, p_id uuid, p_limit integer)
returns table (channel_id uuid, step integer, rank bigint) language sql stable security definer rows 3 set search_path = '' set enable_seqscan = off set jit = off as $$
  select s.channel_id, s.step, s.watched from (
    select c.channel_id, c.watched, (select min(n) from generate_subscripts(p_steps, 1) n where c.words @@ p_steps[n]) as step
    from app.search_channels c where c.words @@ (select string_agg('(' || q::text || ')', ' | ')::tsquery from unnest(p_steps) q)) s
  where p_step is null or s.step > p_step or (s.step = p_step and (s.watched < p_rank or (s.watched = p_rank and s.channel_id > p_id)))
  order by s.step, s.watched desc, s.channel_id limit p_limit $$;
drop function app.search_best(tsquery[], tsquery, tsquery, tsquery, text, boolean, integer, bigint, uuid, integer), app.search_look(text, tsquery, integer), app.search_down(text, bigint, uuid, integer);
alter index app.search_channels_words_idx reset (fastupdate);
alter index app.search_dramas_words_idx reset (fastupdate);
drop index app.search_channels_watched_idx;
