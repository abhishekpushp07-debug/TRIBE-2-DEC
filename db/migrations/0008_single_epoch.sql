-- P003-A.J, D-182. Session lookup and row policies already read app.session_epochs.
-- Replacing in place preserves the auth_admin owner and the existing EXECUTE grants.
create or replace function app.revoke_other_sessions(p_session uuid)
returns table (revoked integer, generation bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := app.actor_id();
begin
  perform set_config('try.auth_op', 'revoke', true);
  if not exists (
    select from app.sessions s
    where s.id = p_session and s.account_id = v_actor and s.generation = app.session_epoch()
      and s.revoked_at is null and s.expires_at > now()
  ) then
    raise exception 'revoke refused: session is not current' using errcode = '42501';
  end if;

  generation := app.logout_everywhere(v_actor);
  update app.sessions s set revoked_at = now()
    where s.account_id = v_actor and s.id <> p_session and s.revoked_at is null;
  get diagnostics revoked = row_count;
  update app.sessions s set generation = revoke_other_sessions.generation where s.id = p_session;
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('session.revoked', jsonb_build_object('revoked', revoked, 'generation', generation),
            'session.revoked:' || v_actor || ':' || generation, v_actor, p_session);
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

alter table app.accounts drop column session_generation;
