-- VD-303 · A pass call is one statement: it says who asks, waits for the lock, checks the grants and notes the pass's number.
-- One row says why nothing is open, or each row is one open episode; whole and single are the Unix seconds until which the drama
-- or this episode alone is open, Infinity for the owner and for a grant without an end.
create function app.give_pass(p_actor uuid, p_epoch bigint, p_session uuid, p_viewer uuid, p_grown boolean, p_drama uuid,
  p_number text, p_life integer, p_finish integer)
returns table (refusal text, reason text, id uuid, number integer, package text, whole double precision, single double precision)
language plpgsql set search_path = '' set plan_cache_mode = 'force_generic_plan' as $$
#variable_conflict use_column
declare v_me uuid; v_cut boolean; v record;
begin
  perform set_config('try.actor_id', coalesce(p_actor::text, ''), true), set_config('try.session_epoch', coalesce(p_epoch::text, ''), true),
    set_config('try.viewer_id', p_viewer::text, true);
  -- A cut, a sign-out and a revoke take this lock (0024) before they list the passes that are out. Each statement below looks
  -- again, so it sees what they did, or they see this pass.
  perform pg_advisory_xact_lock_shared(24, app.pass_lock(p_viewer));
  v_me := app.me();
  v_cut := exists (select from app.pass_blocks b where b.viewer_id = p_viewer and (b.drama_id is null or b.drama_id = p_drama) and b.until > now());
  -- Row security shows a drama to everyone while it is public and to its owner always. That of a stopped channel plays for its
  -- owner alone, a held or removed one for nobody.
  select d.id, d.free_episodes as free, coalesce(d.rating = 'UA16', false) as adult, coalesce(d.owner_id = v_me, false) as mine into v
    from app.dramas d where d.id = p_drama and not d.held and d.state <> 'removed'
      and (d.owner_id = v_me or exists (select from app.channels c where c.id = d.channel_id and c.state = 'active'));
  refusal := case
    when p_actor is not null and (v_me is null or not exists (select from app.sessions s where s.id = p_session and s.revoked_at is null)) then 'SESSION_EXPIRED'
    when v.id is null and v_me is null then 'NOT_AUTHENTICATED'
    when v.id is null then 'NOT_FOUND'
    when v.adult and not v.mine and not p_grown then 'AGE_CHECK_REQUIRED' end;
  if refusal is null then
    -- A UA16 drama has no public address, so its free episodes come from here too, for guests as well, after the age step. A cut
    -- closes what the grants opened, never a free episode. Only a pass that opens a locked episode is noted: a line may name it.
    return query with
      g as (select episode_id, numbers, coalesce(valid_until, 'infinity') as until from app.grants
        where account_id = v_me and drama_id = p_drama and revoked_at is null and valid_from <= now() and (valid_until is null or valid_until > now()) and not v_cut),
      w as (select case when v.mine and not v_cut then 'infinity' else (select max(until) from g where episode_id is null) end as until),
      o as (select e.id, e.number, m.package, v.adult and e.number <= v.free as for_all, w.until as whole,
          (select max(until) from g where g.episode_id = e.id or g.numbers @> e.number) as one
        from w, app.episodes e join app.media_assets m on m.id = e.media_id and m.state = 'ready'
        where e.drama_id = p_drama and not e.held and e.state <> 'removed'),
      note as (insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at)
        select (ends at time zone 'Asia/Kolkata')::date, p_number, p_viewer, p_drama, p_session, ends
        from (select least(now() + make_interval(secs => p_life), max(greatest(whole, one)) + make_interval(secs => p_finish)) + interval '1 minute' as ends
          from o having max(greatest(whole, one)) is not null) t)
      select null::text, null::text, id, number, package, extract(epoch from whole)::float8,
        extract(epoch from case when for_all then 'infinity' else one end)::float8
      from o where for_all or whole is not null or one is not null order by number;
    if found then return; end if;
    refusal := case when v_cut then 'FORBIDDEN' when v_me is null then 'NOT_AUTHENTICATED' else 'EPISODE_LOCKED' end;
  elsif refusal = 'NOT_FOUND' then
    -- Its creator hears the word that everybody hears (rulings 20 and 43), so it is read without an account.
    perform set_config('try.actor_id', '', true);
    reason := (select x.reason from app.departures x where x.id = p_drama);
    if reason is not null then refusal := 'GONE'; end if;
  end if;
  return next;
end $$;
revoke all on function app.give_pass(uuid, bigint, uuid, uuid, boolean, uuid, text, integer, integer) from public;
grant execute on function app.give_pass(uuid, bigint, uuid, uuid, boolean, uuid, text, integer, integer) to app_user;
