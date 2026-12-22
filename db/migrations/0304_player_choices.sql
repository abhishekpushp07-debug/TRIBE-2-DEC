-- VD-809.05 · Whether the next episode starts by itself, kept with the account so that every phone of it plays alike.
-- No row is "on". chosen_at is the phone's time of the tap: the newest tap stands, whichever phone brings it last.
create table app.player_choices (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  autoplay   boolean not null,
  chosen_at  timestamptz not null
);
alter table app.player_choices enable row level security;
create policy player_choices_own on app.player_choices for all to app_user
  using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy player_choices_worker on app.player_choices for select to app_worker using ((select app.worker_id()) is not null);
create policy player_choices_erase on app.player_choices for all to owner_migrator
  using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, update on app.player_choices to app_user;
grant select on app.player_choices to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, sets, why, label, takes) values
  ('player_choices', 'account_id = $1', 0, null, 'next episode by itself', 'Next episode starts by itself / अगला एपिसोड अपने आप', 'autoplay, chosen_at');
alter table app.data_map force row level security;
alter table app.player_choices force row level security;
