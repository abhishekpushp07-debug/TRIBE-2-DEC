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
