-- Where two lanes gave different answers to one question, the one that stays.

-- VD-202.04, VD-708.09 · How many files somebody may send in 24 hours: 200, fewer while a strike counts, more with a clean record,
-- none in a pause. The upload start asks this, and names the number.
create or replace function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz) language plpgsql stable set search_path = '' as $$
begin
  select max(s.paused_until) into paused_until from app.strikes s where s.account_id = p_account and s.voided_at is null and s.paused_until > now();
  if paused_until is not null or app.frozen(p_account) or exists (select from app.channels c where c.owner_id = p_account and c.held) then per_day := 0;
  elsif exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.level = 'strike' and s.ends_at > now()) then per_day := 20;
  elsif exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
    and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null)
    and not exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.ends_at > now()) then per_day := 500;
  else per_day := 200; end if;
end $$;
