-- Back to 0024 and 0039: the records of a closed account go with it again. Those that already stand without a person stay.
drop function app.case_access(uuid);
create or replace function app.grant_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(24, app.pass_lock(new.account_id));
  update app.passes p set over = true where p.viewer_id = new.account_id and p.drama_id = new.drama_id and not p.over
    and p.ends_at > greatest(now() + interval '2 hours', least(new.valid_until, new.revoked_at) + interval '15 minutes')
    and not exists (select from app.grants g where g.account_id = new.account_id and g.drama_id = new.drama_id and g.revoked_at is null
      and (g.episode_id is null or g.episode_id = new.episode_id) and coalesce(g.valid_until, 'infinity') >= p.ends_at - interval '15 minutes');
  if found then perform app.pass_lines(new.account_id); end if;
  return null;
end $$;
create or replace function app.deletion_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', coalesce(d.state, 'none'), 'receipt', d.receipt, 'askedAt', d.asked_at, 'eraseAt', d.erase_at, 'dueAt', d.due_at,
      'dramas', (select count(*) from app.dramas x where x.owner_id = me.id),
      'planned', (select count(*) from app.episodes x where x.owner_id = me.id and x.state = 'scheduled'),
      'uploads', (select count(*) from app.media_assets x where x.owner_id = me.id and x.state = 'uploading'),
      'holders', (select count(distinct g.account_id) from app.grants g join app.dramas x on x.id = g.drama_id
        where x.owner_id = me.id and g.account_id <> me.id and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())))
    from (select app.me() as id) me left join app.deletions d on d.account_id = me.id and d.state <> 'undone' where me.id is not null $$;
alter table app.data_map no force row level security;
update app.data_map set sets = null, why = 'access to episodes' where relation = 'grants';
update app.data_map set days = 0, why = 'the history of access' where relation = 'grant_events';
alter table app.data_map force row level security;
