-- VD-810.06, VD-822.02 · Two more things that go with a person from phone to phone.

-- Up to when he has seen his following feed. The inbox beside it keeps its own mark; '-infinity' there is "nothing read yet".
alter table app.inbox_seen add column following_at timestamptz;

-- The language of the app: null in screen is "as the phone", which somebody can choose too. It has a time of its own, so a
-- change of it never moves the languages and genres, nor they it. A row can hold one without the other.
alter table app.choices
  add column screen    text check (screen in ('en', 'hi')),
  add column screen_at timestamptz,
  alter column chosen_at drop not null,
  add check (chosen_at is not null or screen_at is not null);

alter table app.data_map no force row level security;
update app.data_map set takes = 'languages, genres, chosen_at, screen, screen_at' where relation = 'choices';
alter table app.data_map force row level security;
