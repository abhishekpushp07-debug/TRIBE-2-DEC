alter table app.data_map no force row level security;
delete from app.data_map where relation in ('work_permits', 'work_references');
alter table app.data_map force row level security;
drop function app.print_next(integer, interval), app.end_match(uuid), app.take_sound(uuid, bigint, jsonb), app.take_match(uuid, bigint, jsonb), app.permitted(uuid, bigint),
  app.print_near(uuid, integer, integer[]), app.is_copy(uuid), app.save_print(uuid, text, integer, integer, bytea, bytea);
drop trigger guard_reference on app.dramas;
drop function app.guard_reference();
drop table app.print_tasks, app.print_runs, app.sound_uses, app.sounds, app.work_references, app.work_permits;
drop policy fingerprints_index on app.fingerprints;
drop index app.fingerprints_keys_idx;
drop function app.print_keys(bytea, bytea);
delete from app.print_matches where restriction_id is null;
alter table app.print_matches alter column restriction_id set not null;
alter table app.fingerprints drop column compared_at, drop column version;
create table app.print_bands (
  band     integer not null,
  print_id bigint not null references app.fingerprints (seq) on delete cascade,
  primary key (band, print_id)
);
create index print_bands_print_idx on app.print_bands (print_id);
alter table app.print_bands enable row level security;
alter table app.print_bands force row level security;
create policy print_bands_program on app.print_bands for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy print_bands_worker on app.print_bands for select to app_worker using ((select app.worker_id()) is not null);
grant select on app.print_bands to app_worker;
create function app.save_print(p_media uuid, p_sha text, p_seconds integer, p_hashes bytea, p_bands integer[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.fingerprints', 0));  -- one at a time: the later of two copies sees the first
  insert into app.fingerprints (media_id, sha256, seconds, hashes) values (p_media, p_sha, p_seconds, p_hashes) on conflict (media_id) do nothing returning seq into v_id;
  insert into app.print_bands (band, print_id) select b, v_id from unnest(p_bands) b where v_id is not null on conflict do nothing;
  return v_id;
end $$;
create function app.print_candidates(p_media uuid, p_bands integer[]) returns table (seq bigint, hashes bytea, exact boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select f.seq, f.sha256, m.owner_id from app.fingerprints f join app.media_assets m on m.id = f.media_id where f.media_id = p_media),
    near as materialized (select b.print_id, count(*) as n from app.print_bands b where b.band = any (p_bands) group by b.print_id having count(*) >= 3)
  select f.seq, f.hashes, f.sha256 = me.sha256 from me cross join app.fingerprints f left join near on near.print_id = f.seq left join app.media_assets m on m.id = f.media_id
    where f.seq <> me.seq and (f.sha256 = me.sha256 or f.seq in (select near.print_id from near)) and case when f.case_id is null then f.seq < me.seq and m.owner_id <> me.owner_id and not exists (select from app.print_matches x
        where x.media_id = f.media_id and not exists (select from app.restriction_lifts l where l.restriction_id = x.restriction_id))
      else not exists (select from app.claim_targets t join app.claims c on c.id = t.claim_id where t.case_id = f.case_id and t.state = 'removed' and c.reporter_id = me.owner_id) end
    order by (f.sha256 = me.sha256) desc, near.n desc nulls last limit 40 $$;
revoke all on function app.save_print(uuid, text, integer, bytea, integer[]), app.print_candidates(uuid, integer[]) from public;
grant execute on function app.save_print(uuid, text, integer, bytea, integer[]), app.print_candidates(uuid, integer[]) to app_worker;
