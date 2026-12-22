-- VD-821.12 · What a creator reads about his own episodes: out, held or failed. Each kind has its own switch, and what he switched
-- off is not written at all, so it neither rings nor counts.
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'live', 'held', 'failed', 'premiere', 'sign_in')),
  add constraint inbox_check1 check ((kind in ('live', 'held', 'failed', 'premiere')) = (episode_id is not null));
alter table app.alert_settings drop constraint alert_settings_off_check,
  add constraint alert_settings_off_check check (off <@ array['episode', 'premiere', 'reply', 'mention', 'heart', 'live', 'held', 'failed']);

create function app.entry_wanted() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind = any ((app.alert_choice(new.account_id)).off) then return null; end if;
  return new;
end $$;
revoke all on function app.entry_wanted() from public;
create trigger inbox_wanted before insert on app.inbox for each row when (new.kind in ('live', 'held', 'failed')) execute function app.entry_wanted();

-- An episode that is out for the first time. The entry rings on no phone: he reads it in the app.
create function app.note_live() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.inbox (account_id, kind, event_key, episode_id)
    select d.owner_id, 'live', 'live:' || new.episode_id, new.episode_id from app.dramas d
    where d.id = new.drama_id and session_user in ('app_user', 'app_worker')  -- as inbox_note (0033)
    on conflict do nothing;
  return null;
end $$;
revoke all on function app.note_live() from public;
create trigger release_told after insert on app.releases for each row execute function app.note_live();

-- A decision and a strike ring as a held release does (0210 writes their entry with ring_at): beside the three a day, and at
-- night only in the morning. The message names the notice alone. Two functions of 0148 learn both kinds.
do $$ declare f record; v_text text; begin
  for f in select * from (values
      ('app.push_item(uuid, uuid)', $q$x.kind in ('sign_in', 'held', 'failed')$q$, $q$x.kind in ('sign_in', 'held', 'failed', 'decision', 'strike')$q$),
      ('app.push_data(uuid[], text)', $q$select w.n, coalesce(i.kind, 'episode')$q$, $q$select w.n, w.item, coalesce(i.kind, 'episode')$q$),
      ('app.push_data(uuid[], text)', $q$when kind = 'episode' then named$q$,
        $q$when kind in ('decision', 'strike') then jsonb_build_object('notice_id', item) when kind = 'episode' then named$q$)) x(name, was, now) loop
    v_text := pg_get_functiondef(f.name::regprocedure);
    if position(f.was in v_text) = 0 then raise exception 'not found in %: %', f.name, f.was; end if;
    execute replace(v_text, f.was, f.now);
  end loop;
end $$;
