-- VD phase 7 · Safety, part 5: leaving with 14 days to come back, one's own data as a file, the list outside the database, the
-- monthly report, and the staff log in a chain.
-- One line for every table that knows a person. Erasing and the data file both follow it, and the database lint names a table
-- without a line. days: 0 with the account, 180 when the law's time is over, null never. sets: what the row is emptied to; null
-- deletes it. mine: whose rows, with $1 for the account. takes: the columns of the data file.
create table app.data_map (
  relation text primary key check (relation ~ '^[a-z_]+$'),
  mine     text not null,
  days     smallint check (days >= 0),
  sets     text,
  why      text not null,
  label    text,
  takes    text,
  check ((label is null) = (takes is null))
);
insert into app.data_map (relation, mine, days, sets, why, label, takes) values
  ('accounts', 'id = $1', 0, $q$status = 'closed', email = null, subject = 'erased:' || id$q$, 'an empty shell keeps the numbers of cases and claims', 'Account / खाता', 'created_at, status'),
  ('sessions', 'account_id = $1', 0, null, 'signed-in phones', 'Phones signed in / साइन-इन फ़ोन', 'device_label, created_at, expires_at, revoked_at'),
  ('session_epochs', 'actor_id = $1', null, null, 'a counter; without it an old session could count again', null, null),
  ('idempotency_keys', 'actor_id = $1', 0, null, 'answers to repeated sends', null, null),
  ('outbox_events', 'actor_id = $1', null, null, 'finished events leave by themselves', null, null),
  ('recovery_requests', 'account_id = $1', 0, null, 'help with signing in', 'Help with signing in / साइन-इन में मदद', 'state, requested_at, decided_at'),
  ('draft_probes', 'account_id = $1', 0, null, 'drafts', 'Drafts / ड्राफ़्ट', 'title, created_at'),
  ('channels', 'owner_id = $1', 0, $q$name = 'Deleted', bio = ''$q$, 'an empty shell; its handle is never given again', 'Channel / चैनल', 'name, bio, state, created_at'),
  ('dramas', 'owner_id = $1', 0, $q$title = 'Deleted', synopsis = ''$q$, 'an empty shell, so that whoever holds access reads one honest line', 'Dramas / ड्रामे', 'title, synopsis, language, genres, rating, descriptors, ai_made, state, created_at, published_at'),
  ('episodes', 'owner_id = $1', 0, $q$title = ''$q$, 'an empty shell like its drama', 'Episodes / एपिसोड', 'drama_id, number, title, state, published_at'),
  ('drama_rights', 'owner_id = $1', 0, null, 'the declaration of a drama', 'Rights declared / अधिकारों की घोषणा', 'drama_id, picture, story, music, proof, real_person, person_consent, declared_at'),
  ('grants', 'account_id = $1', 0, null, 'access to episodes', 'Access to episodes / एपिसोड की पहुँच', 'drama_id, episode_id, source, valid_until, revoked_at, created_at'),
  ('media_assets', $q$owner_id = $1 and state <> 'expired' and not exists (select from app.restrictions r where r.effect = 'removal' and r.target_id in (episode_id, drama_id)
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id))$q$, 0, $q$state = 'expired', package = null, digest = null, manifest = null$q$,
    'the files go first; removed ones stay sealed for 180 days', 'Files / फ़ाइलें', 'kind, state, bytes, duration_ms, width, height, created_at'),
  ('safety_verdicts', 'staff_id = $1', null, null, 'what staff judged', null, null),
  ('watch_state', 'viewer_id = $1', 0, null, 'where each episode was left', 'Watched / देखा गया', 'episode_id, position_ms, finished, seen_at'),
  ('watch_spans', 'viewer_id = $1', 0, null, 'history paused, cleared or taken out', 'History settings / इतिहास की सेटिंग',
    'kind, to_timestamp(from_ms / 1000.0) as from_at, case when until_ms < 4102444800000 then to_timestamp(until_ms / 1000.0) end as until_at'),
  ('watch_joins', 'account_id = $1', 0, null, 'the guest phones that joined this account', null, null),
  ('watch_events', 'viewer_id = $1', null, null, 'raw beacons, dropped with their whole day after the count', null, null),
  ('watch_signals', 'viewer_id = $1', null, null, 'raw beacons, dropped with their whole day after the count', null, null),
  ('watch_cards', 'viewer_id = $1', null, null, 'raw beacons, dropped with their whole day after the count', null, null),
  ('watch_viewers', 'viewer_id = $1', null, null, 'what was counted for one day, dropped with it after eight days', null, null),
  ('media_jobs', 'owner_id = $1', null, null, 'numbers of the work on a file; the sweep takes what it left behind', null, null),
  ('staff_members', 'account_id = $1', null, null, 'staff', null, null),
  ('staff_sessions', 'account_id = $1', null, null, 'staff', null, null),
  ('staff_roles', 'account_id = $1', null, null, 'staff', null, null),
  ('staff_log', 'staff_id = $1', null, null, 'what staff did, one year', null, null),
  ('cases', $q$target_id = $1 or target_id in (select x.id from app.dramas x where x.owner_id = $1 union all select x.id from app.episodes x where x.owner_id = $1
      union all select x.id from app.channels x where x.owner_id = $1)$q$, 180, 'seen = null', 'the law: 180 days; the case number stays', null, null),
  ('reports', 'reporter_id = $1', 180, $q$reporter_id = null, text = '', contact = null$q$, 'the law: 180 days', 'Reports sent / भेजी गई शिकायतें', 'receipt, category, text, target_kind, target_id, created_at'),
  ('claims', 'reporter_id = $1', 180, $q$reporter_id = null, claimant = '\x00', claimant_key = '\x00'$q$, 'the law: 180 days', 'Copyright claims / कॉपीराइट दावे', 'receipt, work, proof, created_at'),
  ('claim_targets', 'restriction_id in (select r.id from app.restrictions r where r.owner_id = $1)', 180, 'counter = null, counter_words = null', 'the law: 180 days', 'Answers to claims / दावों के जवाब', 'state, counter_words, countered_at'),
  ('legal_orders', 'entered_by = $1', null, null, 'what staff entered', null, null),
  ('legal_holds', 'set_by = $1', null, null, 'what staff set', null, null),
  ('restrictions', 'owner_id = $1', null, null, 'numbers only: what was hidden, when and by which rule', 'Hidden or removed / छिपाया या हटाया गया', 'target_kind, target_id, effect, rule, created_at'),
  ('restriction_lifts', 'by_id = $1', null, null, 'what staff lifted', null, null),
  ('notices', 'owner_id = $1', 180, null, 'the law: 180 days', 'Notices / सूचनाएँ', 'kind, rule, target_kind, target_id, detail, until, created_at'),
  ('appeals', 'owner_id = $1', 180, $q$text = '---'$q$, 'the law: 180 days', 'Appeals / अपीलें', 'text, outcome, created_at, decided_at'),
  ('strikes', 'account_id = $1', null, null, 'numbers only: they end by themselves and must not end by leaving', 'Strikes / स्ट्राइक', 'level, rule, created_at, ends_at'),
  ('print_matches', 'owner_id = $1', 180, null, 'the law: 180 days', null, null),
  ('rule_editions', 'published_by = $1', null, null, 'what staff published', null, null),
  ('rule_acceptances', 'account_id = $1', 0, null, 'rules accepted', 'Rules accepted / स्वीकार किए नियम', 'scope, edition, locale, accepted_at'),
  ('consents', 'account_id = $1', 0, null, 'choices', 'Choices / आपकी अनुमतियाँ', 'purpose, given, edition, locale, said_at'),
  ('deletions', 'account_id = $1', null, null, 'the receipt of the deletion itself', null, null),
  ('exports', 'account_id = $1', 0, null, 'data files', null, null),
  -- Tables of the other lanes. A line of a table that is not here yet does nothing.
  ('blocks', 'owner_id = $1', 0, null, 'people blocked', 'People blocked / ब्लॉक किए लोग', 'created_at'),
  ('bound_phones', 'account_id = $1', 0, null, 'phones that sign in with the PIN', null, null),
  ('comments', 'account_id = $1', 0, $q$body = '', plain = '', state = 'deleted'$q$, 'an empty place, so that replies stay', 'Comments / टिप्पणियाँ', 'episode_id, body, state, created_at'),
  ('choices', 'account_id = $1', 0, null, 'chosen languages and kinds', 'Chosen languages and kinds / चुनी भाषाएँ और प्रकार', 'languages, genres, chosen_at'),
  ('continue_removed', 'account_id = $1', 0, null, 'taken off the row Continue', null, null),
  ('devices', 'account_id = $1', 0, null, 'push addresses', 'Phones for alerts / सूचना वाले फ़ोन', 'zone, seen_at'),
  ('grant_events', 'grant_id in (select g.id from app.grants g where g.account_id = $1)', 0, null, 'the history of access', null, null),
  ('hides', 'account_id = $1', 0, null, 'not interested', 'Not interested / दिलचस्पी नहीं', 'kind, target_id, reason, created_at'),
  ('inbox', 'account_id = $1', 0, null, 'inbox', 'Inbox / इनबॉक्स', 'kind, note, created_at'),
  ('inbox_seen', 'account_id = $1', 0, null, 'inbox', null, null),
  ('kept_comments', 'account_id = $1', null, null, 'the law: each row ends by itself after 180 days', null, null),
  ('marks', 'account_id = $1', 0, null, 'likes, saves and follows', 'Likes, saves, follows / पसंद, सेव, फ़ॉलो', 'kind, target_id, alerts, created_at'),
  ('otp_challenges', 'account_id = $1', 0, null, 'codes', null, null),
  ('paces', 'account_id = $1', 0, null, 'the likes of one minute', null, null),
  ('pass_blocks', 'viewer_id = $1', null, null, 'what staff cut off', null, null),
  ('passes', 'viewer_id = $1', null, null, 'dropped with their whole day', null, null),
  ('playlists', 'owner_id = $1', 0, null, 'playlists', 'Playlists / प्लेलिस्ट', 'title, visibility, created_at'),
  ('posts', 'owner_id = $1', 0, $q$body = '', plain = '', choices = null, closes_at = null, state = 'deleted'$q$, 'posts', 'Posts / पोस्ट', 'body, state, created_at'),
  ('premieres', 'owner_id = $1', 0, null, 'premieres', 'Premieres / प्रीमियर', 'episode_id, created_at'),
  ('search_settings', 'account_id = $1', 0, null, 'how long searches are kept', 'Search settings / खोज की सेटिंग', 'away::text as not_kept, months'),
  ('searches', 'account_id = $1', 0, null, 'own searches', 'Searches / खोजें', 'word, at'),
  ('shares', 'viewer_id = $1', 0, 'viewer_id = null', 'the link stays, the person goes', 'Links shared / शेयर किए लिंक', 'link, target_id, day'),
  ('votes', 'account_id = $1', 0, null, 'votes', 'Votes / वोट', 'target_id, choice'),
  ('words', 'owner_id = $1', 0, null, 'own blocked words', 'Own blocked words / अपने रोके शब्द', 'typed');
-- With the phone sign-in (0026) an account is a number and a PIN instead of an issuer and a subject.
update app.data_map set sets = $q$status = 'closed', phone_hash = sha256(id::text::bytea), phone_sealed = 'erased-erased-erased', pin_hash = '$argon2id$erased'$q$
  where relation = 'accounts' and exists (select from information_schema.columns where table_schema = 'app' and table_name = 'accounts' and column_name = 'phone_hash');

create table app.deletions (
  id             uuid primary key default uuidv7(),
  account_id     uuid not null references app.accounts (id),
  receipt        text not null unique,
  state          text not null default 'waiting' check (state in ('waiting', 'undone', 'erasing', 'done')),
  restriction_id uuid not null references app.restrictions (id),           -- hides everything; lifted by an undo alone
  asked_at       timestamptz not null default now(),
  erase_at       timestamptz not null default now() + interval '14 days',
  due_at         timestamptz not null default now() + interval '30 days',
  done_at        timestamptz
);
create unique index deletions_one_idx on app.deletions (account_id) where state <> 'undone';
create index deletions_account_idx on app.deletions (account_id);
create index deletions_restriction_idx on app.deletions (restriction_id);
create index deletions_open_idx on app.deletions (state, erase_at) where state in ('waiting', 'erasing');
create table app.erase_tasks (
  id          uuid primary key default uuidv7(),
  deletion_id uuid not null references app.deletions (id),
  relation    text not null references app.data_map (relation),
  days        smallint not null,
  due_at      timestamptz not null,
  done_at     timestamptz,
  changed     integer,
  unique (deletion_id, relation)
);
create index erase_tasks_map_idx on app.erase_tasks (relation);
create index erase_tasks_due_idx on app.erase_tasks (due_at) where done_at is null;

-- For every page that shows a person: gone from the moment they ask.
create function app.leaving(p_account uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.deletions d where d.account_id = p_account and d.state <> 'undone') $$;
create function app.deletion_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', coalesce(d.state, 'none'), 'receipt', d.receipt, 'askedAt', d.asked_at, 'eraseAt', d.erase_at, 'dueAt', d.due_at,
      'dramas', (select count(*) from app.dramas x where x.owner_id = me.id),
      'planned', (select count(*) from app.episodes x where x.owner_id = me.id and x.state = 'scheduled'),
      'uploads', (select count(*) from app.media_assets x where x.owner_id = me.id and x.state = 'uploading'),
      'holders', (select count(distinct g.account_id) from app.grants g join app.dramas x on x.id = g.drama_id
        where x.owner_id = me.id and g.account_id <> me.id and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())))
    from (select app.me() as id) me left join app.deletions d on d.account_id = me.id and d.state <> 'undone' where me.id is not null $$;
create function app.delete_account(p_receipt text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.me(); v_out jsonb;
begin
  if v_me is null then raise exception 'nobody' using errcode = 'TS003'; end if;
  perform pg_advisory_xact_lock(hashtextextended('leave:' || v_me, 0));
  if exists (select from app.staff_roles r where r.account_id = v_me and r.ends_at > now()) then raise exception 'staff first give up their roles' using errcode = 'TS004'; end if;
  if app.leaving(v_me) then raise exception 'asked already' using errcode = 'TS005'; end if;
  insert into app.deletions (account_id, receipt, restriction_id) values (v_me, p_receipt, app.restrict('account', v_me, 'hold', 'deletion', 'account_deleted', null));
  update app.media_assets set state = 'expired', updated_at = now() where owner_id = v_me and state = 'uploading';
  update app.exports set state = 'gone', file = null where account_id = v_me and state <> 'gone';
  v_out := app.deletion_state();
  update app.sessions set revoked_at = now() where account_id = v_me and revoked_at is null;
  update app.session_epochs set epoch = epoch + 1, updated_at = now() where actor_id = v_me;
  return v_out;
end $$;
create function app.undo_deletion() returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  update app.deletions set state = 'undone' where account_id = app.me() and state = 'waiting' and erase_at > now() returning restriction_id into v_id;
  return v_id is not null and app.lift(v_id, 'UNDONE');
end $$;

-- The worker. Whoever is under a legal hold, with a channel, drama or episode of theirs, waits for its end and is named.
create function app.law_waits(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select app.kept_by_law(p_account) or exists (select from app.legal_holds h where h.ended_at is null and h.target_id in (
    select x.id from app.dramas x where x.owner_id = p_account union all select x.id from app.episodes x where x.owner_id = p_account)) $$;
-- Starts what is due. A person under a legal hold waits and holds up nobody else.
create function app.erase_begin(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  v_ids := array(select x.id from app.deletions x where x.state = 'waiting' and x.erase_at <= p_now and not app.law_waits(x.account_id) order by x.erase_at limit 500 for update skip locked);
  update app.deletions set state = 'erasing' where id = any (v_ids);
  insert into app.erase_tasks (deletion_id, relation, days, due_at) select d, m.relation, m.days, p_now + make_interval(days => m.days)
    from unnest(v_ids) d cross join app.data_map m where m.days is not null and to_regclass('app.' || m.relation) is not null;
  return cardinality(v_ids);
end $$;
create function app.erase_open(p_now timestamptz, p_skip uuid[]) returns table (id uuid, relation text, account_id uuid) language sql stable security definer set search_path = '' as $$
  select t.id, t.relation, d.account_id from app.erase_tasks t join app.deletions d on d.id = t.deletion_id
    where t.done_at is null and t.due_at <= p_now and t.id <> all (p_skip) and (t.days = 0 or not app.law_waits(d.account_id)) order by t.due_at, t.relation collate "C", t.id limit 200 $$;
-- Each task by itself: one that fails is named and undone alone. By name: what hangs on another table's rows goes before them.
create function app.erase_run(p_tasks uuid[]) returns table (task uuid, relation text, problem text) language plpgsql security definer set search_path = '' as $$
declare t record; v_n integer;
begin
  perform set_config('try.erasing', 'on', true);
  for t in select x.id, x.relation as rel, d.account_id from app.erase_tasks x join app.deletions d on d.id = x.deletion_id
      where x.id = any (p_tasks) and x.done_at is null order by x.relation collate "C", x.id for update of x skip locked loop
    begin
      execute app.erase_text(t.rel, t.account_id);
      get diagnostics v_n = row_count;
      update app.erase_tasks set done_at = now(), changed = v_n where id = t.id;
    exception when others then task := t.id; relation := t.rel; problem := sqlerrm; return next;
    end;
  end loop;
end $$;
create function app.erase_text(p_relation text, p_account uuid) returns text language sql stable set search_path = '' as $$
  select case when m.sets is null then format('delete from app.%I where ', m.relation) else format('update app.%I set %s where ', m.relation, m.sets) end
    || replace(m.mine, '$1', quote_literal(p_account) || '::uuid') from app.data_map m where m.relation = p_relation $$;
-- Closes what is finished; names the tables a late one still waits for, and the requests a legal hold stops.
create function app.erase_finish(p_now timestamptz) returns table (late text, waits uuid) language plpgsql security definer set search_path = '' as $$
begin
  update app.deletions d set state = 'done', done_at = now() where d.state = 'erasing' and not exists (select from app.erase_tasks t where t.deletion_id = d.id and t.days = 0 and t.done_at is null);
  return query select distinct t.relation, null::uuid from app.erase_tasks t join app.deletions d on d.id = t.deletion_id where d.state = 'erasing' and d.due_at < p_now and t.days = 0 and t.done_at is null;
  return query select null::text, d.id from app.deletions d where d.state = 'waiting' and d.erase_at <= p_now and app.law_waits(d.account_id) order by d.erase_at limit 100;
end $$;
-- Tables that know a person and have no line, and lines the database cannot carry out any more.
create function app.data_gaps() returns table (relation text, problem text) language plpgsql set search_path = '' as $$
declare m app.data_map; v_sql text;
begin
  return query select c.relname::text, 'no line in app.data_map' from pg_catalog.pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
    and not exists (select from app.data_map x where x.relation = c.relname) and (
      exists (select from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attname in ('account_id', 'owner_id', 'viewer_id', 'reporter_id', 'actor_id'))
      or exists (select from pg_catalog.pg_constraint k where k.conrelid = c.oid and k.contype = 'f' and k.confrelid = 'app.accounts'::regclass)) order by 1;
  for m in select * from app.data_map x where to_regclass('app.' || x.relation) is not null order by x.relation loop
    begin
      foreach v_sql in array array[app.erase_text(m.relation, '00000000-0000-0000-0000-000000000000'), app.export_text(m.relation, '00000000-0000-0000-0000-000000000000')] loop
        if v_sql is not null then execute 'explain ' || v_sql; end if;
      end loop;
    exception when others then relation := m.relation; problem := sqlerrm; return next;
    end;
  end loop;
end $$;

-- The data file. It lies here and not in the store: small, erased with one update, and never behind an address.
create table app.exports (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.accounts (id),
  state      text not null default 'asked' check (state in ('asked', 'ready', 'gone')),
  asked_at   timestamptz not null default now(),
  ready_at   timestamptz,
  ends_at    timestamptz,
  bytes      integer,
  downloads  smallint not null default 0,
  file       bytea,
  check (state = 'ready' or file is null)
);
create index exports_account_idx on app.exports (account_id, asked_at desc);
create unique index exports_one_idx on app.exports (account_id) where state = 'asked';
create index exports_open_idx on app.exports (state, asked_at) where state <> 'gone';
create function app.export_ask() returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('export:' || app.me(), 0));
  select e.id into v_id from app.exports e where e.account_id = app.me() and e.state = 'asked';
  if v_id is not null then return v_id; end if;
  if app.velocity('export', jsonb_build_object('viewer', app.me())) > 0 then raise exception 'three a day' using errcode = 'TS010'; end if;
  update app.exports set state = 'gone', file = null where account_id = app.me() and state = 'ready';
  insert into app.exports (account_id) values (app.me()) returning id into v_id;
  return v_id;
end $$;
-- The fifth download takes the file with it.
create function app.export_take(p_id uuid) returns bytea language sql security definer set search_path = '' as $$
  update app.exports e set downloads = e.downloads + 1, state = case when e.downloads >= 4 then 'gone' else e.state end, file = case when e.downloads < 4 then e.file end
    where e.id = p_id and e.account_id = app.me() and e.state = 'ready' and e.ends_at > now() returning old.file $$;
create function app.export_text(p_relation text, p_account uuid) returns text language sql stable set search_path = '' as $$
  select format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from (select %s from app.%I where %s) t', m.takes, m.relation, replace(m.mine, '$1', quote_literal(p_account) || '::uuid'))
    from app.data_map m where m.relation = p_relation and m.takes is not null $$;
create function app.export_rows(p_account uuid, p_relation text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_out jsonb;
begin
  execute app.export_text(p_relation, p_account) into v_out;
  return v_out;
end $$;
create function app.export_save(p_id uuid, p_file bytea, p_now timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update app.exports set state = 'ready', ready_at = p_now, ends_at = p_now + interval '7 days', file = p_file, bytes = length(p_file) where id = p_id and state = 'asked';
  return found;
end $$;
create function app.export_end(p_now timestamptz) returns void language sql security definer set search_path = '' as $$
  update app.exports set state = 'gone', file = null where state = 'ready' and ends_at <= p_now $$;

-- What must never come back although an old copy of the database does: every removal and freeze, its lift, every order, deletion
-- and withdrawn consent. The worker carries the lines to the store within seconds; replay_line() tells a restored database.
create table app.outside_lines (
  id         uuid primary key default uuidv7(),
  seq        bigint generated always as identity unique,
  kind       text not null check (kind in ('removal', 'lift', 'order', 'deletion', 'consent', 'block', 'link')),
  body       jsonb not null,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index outside_lines_open_idx on app.outside_lines (seq) where sent_at is null;
create function app.note_outside() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'restriction_lifts' and not exists (select from app.restrictions r where r.id = (to_jsonb(new) ->> 'restriction_id')::uuid and r.effect in ('removal', 'freeze')) then return null; end if;
  insert into app.outside_lines (kind, body) select tg_argv[0], case tg_argv[0]
    when 'removal' then jsonb_build_object('id', j ->> 'id', 'kind', j ->> 'target_kind', 'target', j ->> 'target_id', 'effect', j ->> 'effect', 'rule', j ->> 'rule', 'at', j ->> 'created_at')
    when 'lift' then jsonb_build_object('id', j ->> 'restriction_id')
    when 'order' then (select jsonb_build_object('id', c.id, 'kind', c.target_kind, 'target', c.target_id, 'received', j ->> 'received_at', 'by', j ->> 'entered_by') from app.cases c where c.id = (j ->> 'case_id')::uuid)
    when 'deletion' then jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'receipt', j ->> 'receipt', 'state', j ->> 'state', 'asked', j ->> 'asked_at', 'erase', j ->> 'erase_at', 'due', j ->> 'due_at')
    else jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'purpose', j ->> 'purpose', 'edition', j ->> 'edition', 'locale', j ->> 'locale', 'said', j ->> 'said_at', 'at', j ->> 'created_at') end
    from (select to_jsonb(new) as j) x;
  return null;
end $$;
create trigger note_outside after insert on app.restrictions for each row
  when (new.effect in ('removal', 'freeze') and current_setting('try.replay', true) is distinct from 'on') execute function app.note_outside('removal');
create trigger note_outside after insert on app.restriction_lifts for each row
  when (current_setting('try.replay', true) is distinct from 'on') execute function app.note_outside('lift');
create trigger note_outside after insert on app.legal_orders for each row
  when (current_setting('try.replay', true) is distinct from 'on') execute function app.note_outside('order');
create trigger note_outside after insert or update of state on app.deletions for each row
  when (current_setting('try.replay', true) is distinct from 'on') execute function app.note_outside('deletion');
create trigger note_outside after insert on app.consents for each row
  when (not new.given and current_setting('try.replay', true) is distinct from 'on') execute function app.note_outside('consent');
create function app.outside_sent(p_ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update app.outside_lines set sent_at = now() where id = any (p_ids) $$;

-- True once for each block made by hand while the database was away, so that lifting one later is not undone by the list.
create function app.urgent_new(p_id uuid, p_body jsonb) returns boolean language sql security definer set search_path = '' as $$
  with fresh as (insert into app.outside_lines (id, kind, body, sent_at) values (p_id, 'block', p_body, now()) on conflict (id) do nothing returning id) select exists (select from fresh) $$;

create function app.replay_deletion(p jsonb) returns boolean language plpgsql set search_path = '' as $$
declare v_account uuid := (p ->> 'account')::uuid; d app.deletions;
begin
  select * into d from app.deletions x where x.id = (p ->> 'id')::uuid;
  if d.id is null and p ->> 'state' <> 'undone' then
    insert into app.deletions (id, account_id, receipt, restriction_id, asked_at, erase_at, due_at) values ((p ->> 'id')::uuid, v_account, p ->> 'receipt',
      app.restrict('account', v_account, 'hold', 'deletion', 'account_deleted', null), (p ->> 'asked')::timestamptz, (p ->> 'erase')::timestamptz, (p ->> 'due')::timestamptz);
    update app.sessions set revoked_at = now() where account_id = v_account and revoked_at is null;
    return true;
  end if;
  if d.state is distinct from 'waiting' or p ->> 'state' <> 'undone' then return false; end if;
  update app.deletions set state = 'undone' where id = d.id;
  return app.lift(d.restriction_id, 'UNDONE');
end $$;
-- applied, known (it is so already) or gone (the thing itself is newer than the restored copy). A person looks at each removal
-- again: its case is opened anew.
create function app.replay_line(p_kind text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; v_target uuid := (p ->> 'target')::uuid; v_done boolean := false;
begin
  if p_kind = 'link' then return 'known'; end if;
  perform set_config('try.replay', 'on', true);
  if p_kind in ('removal', 'order') and app.owner_of(p ->> 'kind', v_target) is null
    or p_kind in ('deletion', 'consent') and not exists (select from app.accounts a where a.id = (p ->> 'account')::uuid)
    or p_kind = 'lift' and not exists (select from app.restrictions r where r.id = v_id) then return 'gone'; end if;
  if p_kind = 'removal' then
    if exists (select from app.restrictions r where r.id = v_id) then return 'known'; end if;
    insert into app.restrictions (id, target_kind, target_id, owner_id, effect, source, rule, case_id, created_at) values (v_id, p ->> 'kind', v_target, app.owner_of(p ->> 'kind', v_target),
      p ->> 'effect', 'restore', p ->> 'rule', app.join_case(p ->> 'kind', v_target, coalesce(app.clock(p ->> 'rule'), app.clock('other'))), (p ->> 'at')::timestamptz);
    v_done := true;
  elsif p_kind = 'lift' then v_done := app.lift(v_id, 'RESTORED');
  elsif p_kind = 'deletion' then v_done := app.replay_deletion(p);
  elsif p_kind = 'order' then
    insert into app.legal_orders (case_id, received_at, entered_by) select app.join_case(p ->> 'kind', v_target, app.clock('court_order')), (p ->> 'received')::timestamptz, (p ->> 'by')::uuid
      on conflict do nothing;
    v_done := found;
  elsif not exists (select from app.consents c where c.account_id = (p ->> 'account')::uuid and c.purpose = p ->> 'purpose' and c.created_at >= (p ->> 'at')::timestamptz) then
    insert into app.consents (id, account_id, purpose, given, edition, locale, said_at, created_at) values (v_id, (p ->> 'account')::uuid, p ->> 'purpose', false,
      (p ->> 'edition')::integer, p ->> 'locale', (p ->> 'said')::timestamptz, (p ->> 'at')::timestamptz);
    v_done := true;
  end if;
  return case when v_done then 'applied' else 'known' end;
end $$;

-- The staff log in a chain (VD-722.11). Once a minute the new lines get a link: the print of each line and one print over all of
-- them and the link before. The day's last link also goes outside, so that a rewritten chain does not pass either.
create table app.log_links (
  seq        bigint generated always as identity primary key,
  prev       bytea not null,
  hash       bytea not null check (octet_length(hash) = 32),
  ids        uuid[] not null,
  prints     bytea[] not null check (cardinality(prints) = cardinality(ids)),
  created_at timestamptz not null default now()
);
create function app.line_print(l app.staff_log) returns bytea language sql stable set search_path = '' set timezone = 'UTC' as $$
  select sha256(convert_to(jsonb_build_array(l.id, l.at, l.staff_id, l.act, l.case_id, l.subject, l.reason, l.refused)::text, 'UTF8')) $$;
create function app.link_print(p_prev bytea, p_ids uuid[], p_prints bytea[]) returns bytea language sql stable set search_path = '' as $$
  select sha256(p_prev || convert_to(array_to_string(p_ids, ',') || array_to_string(p_prints, ','), 'UTF8')) $$;
-- A line of a slow transaction carries an earlier time, so a link looks back a day for lines without one.
create function app.link_log() returns integer language plpgsql security definer set search_path = '' as $$
declare v_last app.log_links; v_ids uuid[]; v_prints bytea[];
begin
  if not pg_try_advisory_xact_lock(hashtextextended('log_links', 0)) then return 0; end if;
  select * into v_last from app.log_links k order by k.seq desc limit 1;
  select array_agg(l.id order by l.id), array_agg(app.line_print(l) order by l.id) into v_ids, v_prints from app.staff_log l
    where (v_last.seq is null or l.at > v_last.created_at - interval '1 day')
      and not exists (select from (select unnest(k.ids) as id from app.log_links k where k.created_at > v_last.created_at - interval '2 days') x where x.id = l.id);
  if v_ids is null then return 0; end if;
  if (v_last.created_at at time zone 'Asia/Kolkata')::date < (now() at time zone 'Asia/Kolkata')::date then
    insert into app.outside_lines (kind, body) values ('link', jsonb_build_object('seq', v_last.seq, 'hash', encode(v_last.hash, 'hex'))); end if;
  insert into app.log_links (prev, hash, ids, prints) values (coalesce(v_last.hash, ''), app.link_print(coalesce(v_last.hash, ''), v_ids, v_prints), v_ids, v_prints);
  return cardinality(v_ids);
end $$;
-- link: the chain itself was changed there. missing, changed, added: that line of the log. The log keeps 13 months.
create function app.check_log() returns table (problem text, line uuid, seq bigint) language sql stable security definer set search_path = '' as $$
  with k as (select x.*, lag(x.hash) over (order by x.seq) as before from app.log_links x),
    linked as (select u.id, u.print, k.seq, k.created_at from k cross join lateral unnest(k.ids, k.prints) u(id, print))
  select 'link', null::uuid, k.seq from k where k.hash <> app.link_print(k.prev, k.ids, k.prints) or k.prev <> coalesce(k.before, k.prev)
  union all select case when l.id is null then 'missing' else 'changed' end, x.id, x.seq from linked x left join app.staff_log l on l.id = x.id
    where (l.id is null and x.created_at > now() - interval '12 months') or app.line_print(l) <> x.print
  union all select 'added', l.id, null from app.staff_log l where l.at < (select max(k.created_at) from k) - interval '10 minutes' and not exists (select from linked x where x.id = l.id) $$;

-- Counts that no rule reads any more, and lines the store has had for a month.
create function app.tidy_safety(p_now timestamptz) returns void language sql security definer set search_path = '' as $$
  delete from app.velocity_counts where bucket < p_now - interval '3 days';
  delete from app.outside_lines where sent_at < p_now - interval '30 days';
  delete from app.log_links where created_at < p_now - interval '14 months' $$;

-- What the law asks to publish every month, by India's calendar.
create function app.monthly_report(p_month date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := p_month::timestamp at time zone 'Asia/Kolkata'; v_to timestamptz := (p_month + interval '1 month')::timestamp at time zone 'Asia/Kolkata';
begin
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  return jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM'),
    'reports', (select count(*) from app.reports r where r.created_at >= v_from and r.created_at < v_to),
    'cases', (select coalesce(jsonb_agg(to_jsonb(t) order by t.category), '[]') from (select c.category, count(*) as opened, count(c.decision) as decided, count(*) filter (where c.decision = 'remove') as removed,
      count(*) filter (where c.decision = 'label_ai') as labelled, count(*) filter (where c.in_time = false or (c.decision is null and c.due_at < now())) as late
      from app.cases c where c.opened_at >= v_from and c.opened_at < v_to group by c.category) t),
    'orders', (select count(*) from app.legal_orders o where o.received_at >= v_from and o.received_at < v_to),
    'foundByMachine', (select count(*) from app.restrictions r where r.source = 'match' and r.created_at >= v_from and r.created_at < v_to),
    'appeals', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to),
    'overturned', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to and a.outcome = 'overturned'),
    'claims', (select count(*) from app.claims c where c.created_at >= v_from and c.created_at < v_to),
    'returned', (select count(*) from app.claim_targets t where t.state = 'returned' and t.ended_at >= v_from and t.ended_at < v_to),
    'late', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'category', c.category, 'dueAt', c.due_at, 'decidedAt', c.decided_at) order by c.due_at), '[]')
      from app.cases c where not c.sealed and c.opened_at >= v_from and c.opened_at < v_to and (c.in_time = false or (c.decision is null and c.due_at < now()))));
end $$;

do $$ declare t text; f text; begin
  -- The functions above reach every table in the list; before this only its own lane's functions did. session_epochs stays out:
  -- app.me() is the one row a role may see there. The staff log is only added to.
  for t in select m.relation from app.data_map m where to_regclass('app.' || m.relation) is not null and m.relation not in ('session_epochs', 'staff_log') union values ('data_map'), ('erase_tasks'), ('outside_lines'), ('log_links') loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
  end loop;
  foreach t in array array['data_map', 'deletions', 'erase_tasks', 'exports', 'outside_lines', 'log_links'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
  grant select on app.data_map, app.deletions, app.erase_tasks, app.outside_lines, app.log_links to app_worker;
  grant select (id, account_id, state, asked_at) on app.exports to app_worker;
  foreach f in array array['app.deletion_state()', 'app.delete_account(text)', 'app.undo_deletion()', 'app.export_ask()', 'app.export_take(uuid)', 'app.leaving(uuid)', 'app.monthly_report(date)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
  foreach f in array array['app.erase_begin(timestamptz)', 'app.erase_open(timestamptz, uuid[])', 'app.erase_run(uuid[])', 'app.erase_finish(timestamptz)', 'app.export_rows(uuid, text)',
      'app.export_save(uuid, bytea, timestamptz)', 'app.export_end(timestamptz)', 'app.outside_sent(uuid[])', 'app.urgent_new(uuid, jsonb)', 'app.replay_line(text, jsonb)', 'app.tidy_safety(timestamptz)', 'app.link_log()', 'app.check_log()'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_worker', f);
  end loop;
end $$;
revoke all on function app.erase_text(text, uuid), app.export_text(text, uuid), app.data_gaps(), app.note_outside(), app.replay_deletion(jsonb), app.law_waits(uuid), app.line_print(app.staff_log),
  app.link_print(bytea, uuid[], bytea[]) from public;
create policy session_epochs_leave on app.session_epochs for update to owner_migrator using (actor_id = (select app.actor_id())) with check (actor_id = (select app.actor_id()));
-- The lint reads the list as the owner of the tables; it holds no person.
create policy data_map_lint on app.data_map for select to owner_migrator using (current_user = 'owner_migrator');
create policy outside_lines_trigger on app.outside_lines for insert to owner_migrator with check (pg_trigger_depth() > 0);
create policy exports_own on app.exports for select to app_user using (account_id = (select app.me()));
grant select (id, account_id, state, asked_at, ready_at, ends_at, bytes, downloads) on app.exports to app_user;
