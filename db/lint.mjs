// P003 database lints (REQ-1201, 1213, 1214, 1215, 1216; Q pocket). Part of `make verify`.
//   node db/lint.mjs db [name]          catalog lints on database `name` (default: a fresh clone of the template)
//   node db/lint.mjs lock-order <files>  the one lock order (db/LOCK-ORDER.md)
// Prints JSON; exits 1 and names every object that breaks a rule.
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import pg from "pg";
import { cloneDb, ensureTemplate, urls } from "./testdb.mjs";

// Relations that hold no personal data and are reached only by the platform (queue, heartbeats, migration ledger).
const NOT_PROTECTED = new Set(["platform.jobs", "platform.worker_heartbeats", "public.schema_migrations"]);
// Keep this list in step with protected-table migrations. pg_class alone cannot show a missing table.
const REQUIRED = Object.freeze([
  "app.accounts", "app.appeals", "app.audit_log", "app.blocks", "app.bound_phones", "app.broadcasts", "app.case_alerts",
  "app.caption_versions",
  "app.age_counts",
  "app.closed_times",
  "app.cases", "app.channels", "app.choices", "app.claim_targets", "app.claims", "app.clocks", "app.comment_rules",
  "app.comments", "app.consents", "app.continue_removed", "app.count_deltas", "app.count_passes", "app.data_map",
  "app.day_counts", "app.deletions", "app.departures", "app.devices", "app.draft_probes", "app.drama_rights", "app.dramas",
  "app.edge_blocks", "app.episode_days", "app.episodes", "app.episodes_gone", "app.erase_tasks", "app.exports",
  "app.feed_lists", "app.fingerprints", "app.grant_events", "app.grants", "app.handles", "app.hides",
  "app.idempotency_keys", "app.inbox", "app.inbox_seen", "app.kept_comments", "app.key_steps", "app.key_words",
  "app.known_files", "app.legal_holds", "app.legal_orders", "app.live_calls", "app.live_days", "app.live_figures",
  "app.live_marks", "app.live_splits", "app.log_links", "app.marks", "app.media_assets",
  "app.known_files", "app.language_words", "app.legal_holds", "app.legal_orders", "app.log_links", "app.marks", "app.media_assets",
  "app.media_jobs", "app.notices", "app.open_languages", "app.otp_challenges", "app.outbox_events", "app.outside_lines", "app.paces",
  "app.pass_blocks", "app.passes", "app.pick_shelves", "app.picks", "app.pin_tries", "app.playlist_items", "app.playlists",
  "app.list_days",
  "app.known_files", "app.legal_holds", "app.legal_orders", "app.log_links", "app.marks", "app.media_assets",
  "app.media_jobs", "app.notices", "app.otp_challenges", "app.outbox_events", "app.outside_lines", "app.paces",
  "app.pass_blocks", "app.passes", "app.pick_shelves", "app.picks", "app.pin_tries", "app.player_choices", "app.playlist_items", "app.playlists",
  "app.posts", "app.premieres", "app.print_bands", "app.print_matches", "app.provider_inbox", "app.push_control",
  "app.rank_days", "app.rank_inputs", "app.recovery_request_history", "app.recovery_requests", "app.related",
  "app.releases", "app.reports", "app.restriction_lifts", "app.restrictions", "app.rule_acceptances", "app.rule_editions",
  "app.safety_verdicts", "app.search_channels", "app.search_counts", "app.search_dramas", "app.search_marks",
  "app.search_names", "app.search_secret", "app.search_settings", "app.search_words", "app.searches",
  "app.season_trailers", "app.session_epochs", "app.sessions", "app.share_codes", "app.share_sources", "app.shares",
  "app.sms_days", "app.spend_days", "app.staff_log", "app.staff_members", "app.staff_roles", "app.staff_sessions", "app.strike_cases",
  "app.strikes", "app.target_counts", "app.velocity_counts", "app.velocity_rules", "app.votes", "app.watch_cards",
  "app.sms_days", "app.staff_log", "app.staff_members", "app.staff_roles", "app.staff_sessions", "app.strike_cases",
  "app.door_weeks", "app.walk_days", "app.walk_rolls", "app.walk_weeks", "app.walkers", "app.wall_places",
  "app.strikes", "app.target_counts", "app.text_checks", "app.velocity_counts", "app.velocity_rules", "app.votes", "app.watch_cards",
  "app.strikes", "app.target_counts", "app.velocity_counts", "app.velocity_rules", "app.votes", "app.watch_aside", "app.watch_cards",
  "app.watch_events", "app.watch_joins", "app.watch_rolls", "app.watch_salts", "app.watch_signals", "app.watch_spans",
  "app.watch_state", "app.watch_viewers", "app.word_lists", "app.word_state", "app.words", "app.words_out",
]);
const FIXTURES = Object.freeze({
  "_spine_probe.accounts": "9001_spine_probe",
  "_spine_probe.notes": "9001_spine_probe",
  "_spine_probe.events": "9002_spine_probe_events",
  "_spine_probe.effects": "9003_command_probe",
});
// Columns of app that only the platform writes (VD-103.06): a hold, in every table that has one, and what our conversion made.
const PLATFORM_ONLY = ["held", "media_assets.package", "media_assets.digest", "media_assets.manifest", "media_assets.sha256"];
// Keep in sync with the relations declared through app.make_append_only.
const APPEND_ONLY = Object.freeze([
  "app.audit_log",
  "app.recovery_request_history",
  "app.restriction_lifts",
  "app.restrictions",
  "app.staff_log",
  "_spine_probe.events",
]);
const ROLES = ["owner_migrator", "app_user", "app_worker", "app_guest", "app_staff", "epoch_admin", "auth_admin"];
const SNAKE = /^_?[a-z][a-z0-9_]*$/;
const USER_SCHEMAS = "n.nspname not in ('pg_catalog','information_schema','pg_toast') and n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast_temp%'";

/** `-- lint:allow <rule> <schema.table.column>` comments in the migration files. */
function allowances() {
  const out = new Set();
  for (const d of ["migrations", "test-migrations"]) for (const f of readdirSync(join(import.meta.dirname, d)))
    for (const m of readFileSync(join(import.meta.dirname, d, f), "utf8").matchAll(/--\s*lint:allow\s+([\w-]+)\s+([\w.]+)/g)) out.add(`${m[1]} ${m[2]}`);
  return out;
}

export async function lintDb(url) {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  const problems = []; const allow = allowances();
  try {
    const roles = (await c.query("select rolname, rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname = any($1) order by 1", [ROLES])).rows;
    for (const r of ROLES) if (!roles.some((x) => x.rolname === r)) problems.push(`role ${r}: missing`);
    for (const r of roles) {
      if (r.rolsuper) problems.push(`role ${r.rolname}: is superuser`);
      if (r.rolbypassrls) problems.push(`role ${r.rolname}: has BYPASSRLS`);
      if (["app_guest", "app_staff", "epoch_admin", "auth_admin"].includes(r.rolname) && r.rolcanlogin) problems.push(`role ${r.rolname}: reserved but can log in`);
    }
    for (const o of (await c.query(`select n.nspname||'.'||c.relname rel, pg_get_userbyid(c.relowner) owner from pg_class c join pg_namespace n on n.oid=c.relnamespace where ${USER_SCHEMAS} and pg_get_userbyid(c.relowner) like 'app\\_%'`)).rows)
      problems.push(`${o.rel}: owned by runtime role ${o.owner}`);

    const tables = (await c.query(`select c.oid, n.nspname||'.'||c.relname rel, c.relrowsecurity enabled, c.relforcerowsecurity forced,
        (select count(*)::int from pg_policy p where p.polrelid=c.oid) policies,
        (select count(*)::int from pg_policy p where p.polrelid=c.oid and p.polcmd in ('*','a','w') and p.polwithcheck is null) writes_without_check
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and ${USER_SCHEMAS} order by 2`)).rows;
    const inventory = tables.filter((t) => !NOT_PROTECTED.has(t.rel)).map(({ oid: _oid, rel, ...t }) => ({ relation: rel, ...t }));
    const present = new Set(tables.map((t) => t.rel));
    const required = [...REQUIRED];
    if (present.has("public.schema_migrations")) {
      const applied = await c.query("select version from public.schema_migrations where version like '9%'");
      const versions = new Set(applied.rows.map((row) => row.version));
      for (const [rel, version] of Object.entries(FIXTURES)) if (versions.has(version)) required.push(rel);
    } else {
      problems.push("public.schema_migrations: missing migration ledger");
    }
    for (const rel of required.sort()) if (!present.has(rel)) problems.push(`${rel}: missing protected table`);
    for (const t of inventory) {
      if (!t.enabled) problems.push(`${t.relation}: row security not enabled`);
      if (!t.forced) problems.push(`${t.relation}: row security not forced`);
      if (!t.policies) problems.push(`${t.relation}: no policy`);
      if (t.writes_without_check) problems.push(`${t.relation}: a write policy has no WITH CHECK`);
    }

    // app_user is the API: whatever it may write, a mistake in one route can write.
    const open = await c.query(`
      select n.nspname||'.'||t.relname||'.'||a.attname as place, p.op
      from pg_attribute a join pg_class t on t.oid = a.attrelid join pg_namespace n on n.oid = t.relnamespace
      cross join (values ('INSERT'), ('UPDATE')) p(op)
      where n.nspname = 'app' and t.relkind in ('r','p') and (a.attname = any($1) or t.relname||'.'||a.attname = any($1)) and not a.attisdropped
        and has_column_privilege('app_user', t.oid, a.attnum, p.op)
      order by 1, 2`, [PLATFORM_ONLY]);
    for (const g of open.rows) problems.push(`${g.place}: only the platform writes it, but app_user has ${g.op}`);

    // Recheck effective grants after all migrations. UPDATE may apply to just one column.
    const history = tables.filter((t) => APPEND_ONLY.includes(t.rel));
    const apps = ROLES.filter((role) => role.startsWith("app_"));
    const grants = await c.query(`
      select t.rel, r.rolname, p.op
      from unnest($1::text[], $2::oid[]) t(rel, oid) cross join pg_roles r
      cross join (values ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(op)
      where r.rolname = any($3) and case when p.op = 'UPDATE'
        then has_any_column_privilege(r.oid, t.oid, p.op)
        else has_table_privilege(r.oid, t.oid, p.op) end
      order by t.rel collate "C", r.rolname, p.op`, [history.map((t) => t.rel), history.map((t) => t.oid), apps]);
    for (const g of grants.rows)
      problems.push(`${g.rel}: append-only table grants ${g.op} to ${g.rolname}`);

    // A table that knows a person says in app.data_map how it is erased and exported (0039).
    if ((await c.query("select to_regprocedure('app.data_gaps()') is not null as here")).rows[0].here)
      for (const g of (await c.query("select relation, problem from app.data_gaps()")).rows)
        problems.push(`app.${g.relation}: ${g.problem}`);

    for (const w of (await c.query(`select n.nspname||'.'||c.relname rel, p.polname from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace
        where pg_get_expr(p.polqual, p.polrelid) = 'true' or pg_get_expr(p.polwithcheck, p.polrelid) = 'true'`)).rows)
      if (!NOT_PROTECTED.has(w.rel)) problems.push(`${w.rel}: policy ${w.polname} is always true (it grants every row)`);

    const names = (await c.query(`select 'schema' k, nspname n from pg_namespace n where ${USER_SCHEMAS} and nspname <> 'public'
      union all select case c.relkind when 'i' then 'index' else 'relation' end, n.nspname||'.'||c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where ${USER_SCHEMAS} and c.relkind in ('r','p','v','m','i','S')
      union all select 'constraint', n.nspname||'.'||co.conname from pg_constraint co join pg_namespace n on n.oid=co.connamespace where ${USER_SCHEMAS}`)).rows;
    for (const x of names) if (!x.n.split(".").every((p) => SNAKE.test(p))) problems.push(`${x.k} ${x.n}: not snake_case`);

    const cols = (await c.query(`select n.nspname||'.'||c.relname rel, a.attname col, format_type(a.atttypid, a.atttypmod) type,
        a.atttypid = 'timestamp'::regtype is_timestamp, a.atttypid = 'timestamptz'::regtype is_timestamptz,
        exists (select 1 from pg_constraint k where k.conrelid=c.oid and k.contype='c' and a.attnum = any(k.conkey)) has_check
      from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
      where c.relkind in ('r','p') and a.attnum > 0 and not a.attisdropped and ${USER_SCHEMAS} order by 1, a.attnum`)).rows;
    const tableCols = new Map(); for (const x of cols) { if (!tableCols.has(x.rel)) tableCols.set(x.rel, new Map()); tableCols.get(x.rel).set(x.col, x.type); }
    for (const x of cols) {
      const at = `${x.rel}.${x.col}`;
      if (!SNAKE.test(x.col)) problems.push(`column ${at}: not snake_case`);
      if (x.col === "id" && x.type !== "uuid" && !allow.has(`id-type ${at}`)) problems.push(`${at}: ids are uuid (is ${x.type})`);
      if (x.is_timestamp) problems.push(`${at}: times are timestamptz (is ${x.type})`);
      else if (/_at$/.test(x.col) && !x.is_timestamptz) problems.push(`${at}: *_at columns are timestamptz (is ${x.type})`);
      if (/_paise$/.test(x.col)) {
        if (x.type !== "bigint") problems.push(`${at}: money is bigint paise (is ${x.type})`);
        if (tableCols.get(x.rel).get("currency") !== "text") problems.push(`${at}: a paise column needs a text currency column on ${x.rel}`);
      }
      if (x.type === "money" || (/(amount|price|total|fee|balance)/.test(x.col) && /^(numeric|real|double)/.test(x.type))) problems.push(`${at}: money is bigint paise plus currency (is ${x.type})`);
      if (["state", "status"].includes(x.col) && (x.type !== "text" || !x.has_check)) problems.push(`${at}: a state is text with a CHECK list (is ${x.type}${x.has_check ? "" : ", no CHECK"})`);
    }

    const fks = (await c.query(`select n.nspname||'.'||c.relname rel, co.conname, co.conkey,
        (select string_agg(a.attname, ',' order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum = any(co.conkey)) cols,
        exists (select 1 from pg_index i where i.indrelid=c.oid and i.indisvalid and i.indpred is null
          -- indkey ends with INCLUDE payload, which cannot serve a lookup.
          and i.indnkeyatts >= cardinality(co.conkey)
          and (i.indkey::int2[])[0:cardinality(co.conkey)-1] @> co.conkey
          and (i.indkey::int2[])[0:cardinality(co.conkey)-1] <@ co.conkey) indexed
      from pg_constraint co join pg_class c on c.oid=co.conrelid join pg_namespace n on n.oid=c.relnamespace where co.contype='f' and ${USER_SCHEMAS}`)).rows;
    for (const f of fks) if (!f.indexed) problems.push(`${f.rel}.${f.cols}: foreign key ${f.conname} has no index`);
    return { ok: problems.length === 0, database: (await c.query("select current_database() d")).rows[0].d, roles, inventory, foreign_keys: fks.length, problems };
  } finally { await c.end(); }
}

const RANK = [[/^class(es)?$/, "class"], [/^batch(es)?$/, "batch"], [/^enrol?ments?$|^enrollments?$/, "enrolment"], [/^orders?$/, "order"]];
export function lintLockOrder(files) {
  const problems = [];
  for (const f of files) {
    const s = readFileSync(f, "utf8"); const hits = [];
    for (const m of s.matchAll(/lock\s+table\s+(?:only\s+)?([\w.]+)/gi)) hits.push([m.index, m[1]]);
    for (const m of s.matchAll(/from\s+([\w.]+)[^;]*?\bfor\s+(?:no\s+key\s+)?update\b/gi)) hits.push([m.index, m[1]]);
    hits.sort((a, b) => a[0] - b[0]);
    let best = -1, bestName = "";
    for (const [, t] of hits) {
      const i = RANK.findIndex(([re]) => re.test(t.split(".").pop().toLowerCase())); if (i < 0) continue;
      if (i < best) problems.push(`${basename(f)}: takes ${RANK[i][1]} after ${bestName} (order is class, batch, enrolment, order)`);
      else { best = i; bestName = RANK[i][1]; }
    }
  }
  return { ok: problems.length === 0, files: files.length, problems };
}

const [cmd, ...rest] = process.argv.slice(2);
if (import.meta.filename === process.argv[1]) {
  let out;
  if (cmd === "lock-order") out = lintLockOrder(rest);
  else if (cmd === "db") {
    let name = rest[0], drop = async () => {};
    if (!name) { await ensureTemplate(); const d = await cloneDb("lint"); name = d.name; drop = d.drop; }
    try { out = await lintDb(urls(name).migrator); } finally { await drop(); }
  } else { console.error("usage: node db/lint.mjs db [name] | lock-order <files>"); process.exit(2); }
  console.log(JSON.stringify(out));
  process.exit(out.ok ? 0 : 1);
}
