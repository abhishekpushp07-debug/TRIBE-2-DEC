-- VD-319.02 to .04 · An account plays locked episodes on two phones at once. Each of its two places is one row, so there is never a
-- third. A place belongs to its phone until another phone takes it, and another one may as soon as "until" has passed, its phone was
-- signed out, or the viewer says "play here instead". A phone that comes back out of a tunnel is therefore still in its place, and
-- after an outage nobody has to ask again.
create table app.play_places (
  account_id uuid not null,
  slot       smallint not null check (slot in (1, 2)),
  session_id uuid not null,                                               -- the phone
  until      timestamptz not null,                                        -- moved on by the signs of life in its watch records
  primary key (account_id, slot),
  unique (account_id, session_id)
) with (fillfactor = 70);

-- A place for this phone: its own, the one of the phone it names, an empty one, or the one that ran out first. No row in the answer
-- means it has one now; otherwise these are the phones that hold both. The caller holds the viewer's pass lock (0024) alone, so two
-- phones never find the same place free.
create function app.take_place(p_session uuid, p_instead uuid) returns table (id uuid, name text) language plpgsql set search_path = '' as $$
begin
  insert into app.play_places (account_id, slot, session_id, until)
    select (select app.me()), n, p_session, now() + interval '90 seconds'
      from unnest(array[1, 2]) n left join app.play_places h on h.account_id = (select app.me()) and h.slot = n
        left join app.sessions s on s.id = h.session_id and s.revoked_at is null and s.expires_at > now()
      where s.id is null or h.until <= now() or h.session_id in (p_session, p_instead)
      order by (h.session_id = p_session) is true desc, (h.session_id = p_instead) is true desc, h.until nulls first limit 1
    on conflict (account_id, slot) do update set session_id = excluded.session_id, until = excluded.until;
  if found then return; end if;
  return query select s.id, s.device_label from app.play_places h join app.sessions s on s.id = h.session_id
    where h.account_id = (select app.me()) order by h.slot;
end $$;

-- The passes of a phone that lost its place are over, or it would play on as a third. What it saves is no play: a pass for a
-- download lives for days, one for playing at most 91 minutes.
create function app.place_moved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.passes set over = true where viewer_id = new.account_id and session_id = old.session_id and not over
    and ends_at > now() and ends_at < now() + interval '2 hours';
  if found then perform app.pass_lines(new.account_id); end if;
  return null;
end $$;
create trigger place_moved after update of session_id on app.play_places for each row
  when (old.session_id <> new.session_id) execute function app.place_moved();

-- What many phones said about their places, in one write: for how many seconds more each keeps its own. The answer names the phones
-- that have none any more. A row that a pass call holds at this moment is left to that call, so the two never wait for each other.
create function app.place_signs(p_accounts uuid[], p_phones uuid[], p_seconds integer[]) returns setof uuid
language sql security definer set search_path = '' as $$
  with said as (select distinct on (account_id, session_id) account_id, session_id, seconds
      from unnest(p_accounts, p_phones, p_seconds) with ordinality as s(account_id, session_id, seconds, at) order by account_id, session_id, at desc),
    own as (select p.account_id, p.slot, s.seconds from app.play_places p join said s using (account_id, session_id) for update of p skip locked),
    kept as (update app.play_places p set until = now() + make_interval(secs => o.seconds) from own o where p.account_id = o.account_id and p.slot = o.slot)
  select session_id from said s where not exists (select from app.play_places p where p.account_id = s.account_id and p.session_id = s.session_id);
$$;

alter table app.play_places enable row level security; alter table app.play_places force row level security;
create policy places_own    on app.play_places for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy places_signs  on app.play_places for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
create policy places_worker on app.play_places for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy play_places_erase on app.play_places for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, update (session_id, until) on app.play_places to app_user;
grant select, delete on app.play_places to app_worker;
revoke all on function app.take_place(uuid, uuid), app.place_moved(), app.place_signs(uuid[], uuid[], integer[]) from public;
grant execute on function app.take_place(uuid, uuid), app.place_signs(uuid[], uuid[], integer[]) to app_user;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('play_places', 'account_id = $1', 0, 'the two phones that play, gone a day after the last play');
alter table app.data_map force row level security;
