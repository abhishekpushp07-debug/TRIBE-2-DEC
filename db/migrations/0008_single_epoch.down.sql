-- Rebuild the old mirror from the live epoch before allowing a default for new rows.
-- The NOT NULL change rejects a missing source and rolls back the entire migration.
alter table app.accounts add column session_generation bigint check (session_generation > 0);
select set_config('try.auth_op', 'restore_epoch', true);
update app.accounts a set session_generation = e.epoch
  from app.session_epochs e where e.actor_id = a.id;
select set_config('try.auth_op', '', true);
alter table app.accounts
  alter column session_generation set not null,
  alter column session_generation set default 1;
grant select (session_generation) on app.accounts to app_user;

-- Restore the 0005 definition and its write to the mirror.
create or replace function app.revoke_other_sessions(p_session uuid)
returns table (revoked integer, generation bigint) language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := app.actor_id(); v_epoch bigint; v_n integer;
begin
  perform set_config('try.auth_op', 'revoke', true);
  if not exists (select 1 from app.sessions s where s.id = p_session and s.account_id = v_actor and s.revoked_at is null
                   and s.generation = app.session_epoch() and s.expires_at > now()) then
    raise exception 'revoke refused: session is not current' using errcode = '42501';
  end if;
  v_epoch := app.logout_everywhere(v_actor);
  update app.sessions s set revoked_at = now() where s.account_id = v_actor and s.id <> p_session and s.revoked_at is null;
  get diagnostics v_n = row_count;
  update app.sessions s set generation = v_epoch where s.id = p_session;
  update app.accounts a set session_generation = v_epoch where a.id = v_actor;
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('session.revoked', jsonb_build_object('revoked', v_n, 'generation', v_epoch), 'session.revoked:' || v_actor || ':' || v_epoch, v_actor, p_session);
  perform set_config('try.auth_op', '', true); return query select v_n, v_epoch;
end $$;
