// P007 E–G (REQ-1601..1612), VD-121: accounts, sessions and recovery requests. sign-in.test.mjs has the steps of sign-in.
// Forced row security, CHECK states, foreign keys with filter indexes, least-privilege grants, hashed session tokens bound
// to the account's session generation, and revoke through the D-144 epoch function.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import pg from "pg";
import { cloneDb, emptyDb, ensureTemplate } from "../testdb.mjs";

const dbs = [];
after(async () => { for (const d of dbs) await d.drop(); });
async function clone(tag) {
  if (!dbs.length) await ensureTemplate();
  const d = await cloneDb(tag); dbs.push(d); return d;
}
async function q(url, sql, params = []) { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return await c.query(sql, params); } finally { await c.end(); } }
const h = (s) => createHash("sha256").update(s).digest();
const tok = () => randomBytes(32).toString("base64url");
async function asActor(url, actor, epoch, fn) {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)", [actor, String(epoch)]);
    const r = await fn(c); await c.query("commit"); return r; } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { await c.end(); }
}
// The local fixture observes the same historical grants even when the worker cannot log in.
const run = promisify(execFile);
async function outbox(d, topic) {
  assert.match(d.name, /^t_(acct_(signin|revoke|rls)|singleepoch)_[a-f0-9]{8}$/);
  const { stdout } = await run("bash", [join(import.meta.dirname, "../../scripts/pg-local.sh"),
    "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", d.name, "-c", `
      begin read only;
      set local role app_worker;
      set local try.worker_id = 'w-test';
      select json_build_object('role', current_user,
        'account.created', count(*) filter (where topic = 'account.created'),
        'session.revoked', count(*) filter (where topic = 'session.revoked'),
        'recovery.opened', count(*) filter (where topic = 'recovery.opened'))
      from app.outbox_events;
      commit;`]);
  const counts = JSON.parse(stdout);
  assert.equal(counts.role, "app_worker");
  return counts[topic];
}
// Test-only reach into auth_admin rows: the migrator is a member of auth_admin, whose policies need try.auth_op bound.
async function asAuth(d, sql, params = []) {
  const c = new pg.Client({ connectionString: d.urls.migrator }); await c.connect();
  try { await c.query("begin"); await c.query("select set_config('try.auth_op','test_tamper',true)"); const r = await c.query(sql, params); await c.query("commit"); return r; } finally { await c.end(); }
}
const signIn = (url, issuer, subject, email, token, shared = false) =>
  q(url, "select * from app.sign_in($1,$2,$3,$4,$5,$6)", [issuer, subject, email, h(token), shared, 3600]).then((r) => r.rows[0]);

test("E tables: forced row security on all four, CHECK states, one account per number, FK filter indexes, token stored only as a hash", async () => {
  const d = await clone("acct_tables");
  const t = (await q(d.urls.migrator, "select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace='app'::regnamespace and relname in ('accounts','sessions','recovery_requests','otp_challenges') order by 1")).rows;
  assert.deepEqual(t.map((r) => [r.relname, r.relrowsecurity, r.relforcerowsecurity]), [["accounts", true, true], ["otp_challenges", true, true], ["recovery_requests", true, true], ["sessions", true, true]]);
  const cols = (await q(d.urls.migrator, "select column_name, data_type from information_schema.columns where table_schema='app' and table_name='sessions'")).rows;
  assert.ok(cols.some((c) => c.column_name === "token_hash" && c.data_type === "bytea"));
  assert.ok(!cols.some((c) => /^token$|plain/.test(c.column_name)), "no plaintext token column");
  const idx = (await q(d.urls.migrator, "select indexdef from pg_indexes where schemaname='app' and tablename in ('accounts','sessions','recovery_requests','otp_challenges')")).rows.map((r) => r.indexdef).join("\n");
  for (const re of [/UNIQUE.*accounts.*\(phone_hash\)/, /sessions.*\(account_id/, /UNIQUE.*sessions.*\(token_hash\)/, /recovery_requests.*\(account_id/, /otp_challenges.*\(phone_hash, created_at\)/]) assert.match(idx, re);
  const checks = (await q(d.urls.migrator, "select conrelid::regclass::text t, pg_get_constraintdef(oid) c from pg_constraint where contype='c' and connamespace='app'::regnamespace")).rows;
  const has = (t, re) => assert.ok(checks.some((r) => r.t === t && re.test(r.c)), `${t} check ${re}`);
  has("app.recovery_requests", /'open'.*'proof_needed'.*'approved'.*'rejected'.*'expired'/); has("app.accounts", /'active'.*'locked'.*'closed'/); has("app.sessions", /length\(token_hash\) = 32/);
  const fk = (await q(d.urls.migrator, "select conrelid::regclass::text t from pg_constraint where contype='f' and connamespace='app'::regnamespace and confrelid='app.accounts'::regclass order by 1")).rows.map((r) => r.t);
  for (const t of ["app.bound_phones", "app.recovery_requests", "app.sessions"]) assert.ok(fk.includes(t), t);
});

test("E grants: app_user cannot read token or code hashes, cannot write accounts or sessions directly; auth_admin cannot log in", async () => {
  const d = await clone("acct_grants");
  const id = "11111111-1111-4111-8111-111111111111";
  for (const sql of ["select token_hash from app.sessions", "select code_hash from app.otp_challenges", "insert into app.accounts(terms_version) values ('2026-12')", "update app.sessions set revoked_at=now()"])
    await assert.rejects(asActor(d.urls.app_user, id, 1, (c) => c.query(sql)), /permission denied/, sql);
  const r = (await q(d.urls.migrator, "select rolcanlogin, rolsuper, rolbypassrls from pg_roles where rolname='auth_admin'")).rows[0];
  assert.deepEqual(r, { rolcanlogin: false, rolsuper: false, rolbypassrls: false });
});

test("F session lookup: a valid token resolves to its account and generation; an unknown, expired or revoked one resolves to nothing", async () => {
  const d = await clone("acct_lookup");
  const t1 = tok(); const a = await signIn(d.urls.app_user, "https://issuer.test", "sub-9", null, t1);
  const look = async (t) => (await q(d.urls.app_user, "select * from app.session_actor($1)", [h(t)])).rows;
  const [s] = await look(t1); assert.equal(s.account_id, a.account_id); assert.equal(Number(s.generation), 1);
  assert.deepEqual(await look(tok()), []);
  await asAuth(d, "update app.sessions set expires_at = now() - interval '1 second'");
  assert.deepEqual(await look(t1), []);
});

test("F revoke: other devices lose access at once through the D-144 epoch; the calling device keeps its session; session.revoked is emitted", async () => {
  const d = await clone("acct_revoke");
  const mine = tok(); const other = tok();
  const a = await signIn(d.urls.app_user, "https://issuer.test", "sub-r", null, mine);
  await signIn(d.urls.app_user, "https://issuer.test", "sub-r", null, other);
  const [me] = (await q(d.urls.app_user, "select * from app.session_actor($1)", [h(mine)])).rows;
  const r = await asActor(d.urls.app_user, a.account_id, me.generation, (c) => c.query("select * from app.revoke_other_sessions($1)", [me.session_id]));
  assert.equal(r.rows[0].revoked, 1); assert.equal(Number(r.rows[0].generation), 2);
  assert.deepEqual((await q(d.urls.app_user, "select session_id, account_id, ended from app.session_actor($1)", [h(other)])).rows,
    [{ session_id: null, account_id: null, ended: "ended" }]);
  const [still] = (await q(d.urls.app_user, "select * from app.session_actor($1)", [h(mine)])).rows; assert.equal(Number(still.generation), 2);
  assert.equal(await outbox(d, "session.revoked"), 1);
  await assert.rejects(asActor(d.urls.app_user, a.account_id, 1, (c) => c.query("select * from app.revoke_other_sessions($1)", [me.session_id])), /refused|not current/);
});

test("G row security: an account sees only its own account and sessions; a forged epoch sees zero rows; recovery requests are for staff", async () => {
  const d = await clone("acct_rls");
  const A = await signIn(d.urls.app_user, "https://issuer.test", "sub-a", null, tok());
  const B = await signIn(d.urls.app_user, "https://issuer.test", "sub-b", null, tok());
  const seen = (actor, epoch) => asActor(d.urls.app_user, actor, epoch, async (c) => ({
    accounts: (await c.query("select id from app.accounts")).rows.map((r) => r.id),
    sessions: (await c.query("select account_id from app.sessions")).rows.map((r) => r.account_id),
  }));
  assert.deepEqual(await seen(A.account_id, 1), { accounts: [A.account_id], sessions: [A.account_id] });
  assert.deepEqual(await seen(B.account_id, 1), { accounts: [B.account_id], sessions: [B.account_id] });
  assert.deepEqual(await seen(A.account_id, 7), { accounts: [], sessions: [] });
  for (const sql of ["select id from app.recovery_requests", "insert into app.recovery_requests(reason) values ('lost_number')"])
    await assert.rejects(asActor(d.urls.app_user, A.account_id, 1, (c) => c.query(sql)), /permission denied/, sql);
  const open = () => q(d.urls.app_user, "select request_id as id from app.recovery_open(1,array[$1::bytea],'sealed number of a phone',$2,'lost_number')", [h("n"), h("device")]).then((r) => r.rows[0].id);
  assert.equal(await open(), await open());
  assert.equal(await outbox(d, "recovery.opened"), 1);
});

test("G draft probes: an account reads and writes only its own probe rows", async () => {
  const d = await clone("acct_probe");
  const A = await signIn(d.urls.app_user, "https://issuer.test", "sub-pa", null, tok());
  const B = await signIn(d.urls.app_user, "https://issuer.test", "sub-pb", null, tok());
  await asActor(d.urls.app_user, A.account_id, 1, (c) => c.query("insert into app.draft_probes(account_id, title) values ($1, 'Tara draft')", [A.account_id]));
  await assert.rejects(asActor(d.urls.app_user, B.account_id, 1, (c) => c.query("insert into app.draft_probes(account_id, title) values ($1, 'x')", [A.account_id])), /row-level security/);
  const titles = (actor) => asActor(d.urls.app_user, actor, 1, async (c) => (await c.query("select title from app.draft_probes")).rows.map((r) => r.title));
  assert.deepEqual(await titles(A.account_id), ["Tara draft"]); assert.deepEqual(await titles(B.account_id), []);
});

// P003-A.J. Run the real migration pair alone against populated 0007 databases.
// Neither later product migrations nor changes to the shared template affect these cases.
async function beforeEpoch(t) {
  const d = await emptyDb("singleepoch");
  t.after(d.drop);
  const dir = await mkdtemp(join(tmpdir(), "epoch-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const src = join(import.meta.dirname, "../migrations");
  const files = await readdir(src);
  const copy = (match) => Promise.all(files.filter(match).map((name) => copyFile(join(src, name), join(dir, name))));
  const migrate = async (command) => {
    const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, "../migrate.mjs"), command], {
      env: { ...process.env, DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: dir },
    });
    return JSON.parse(stdout);
  };
  await copy((name) => name < "0008_");
  await migrate("up");
  await copy((name) => name.startsWith("0008_"));
  const shadow = async () => (await q(d.urls.migrator, `
    select attnotnull, atttypid::regtype::text as type from pg_attribute
    where attrelid = 'app.accounts'::regclass and attname = 'session_generation' and not attisdropped`)).rows;
  const contract = async () => (await q(d.urls.migrator, `
    select pg_get_userbyid(proowner) as owner, prosecdef, proconfig, proacl::text as grants
    from pg_proc where oid = 'app.revoke_other_sessions(uuid)'::regprocedure`)).rows[0];
  const user = d.urls.app_user;
  const login = (who, token = tok()) => signIn(user, "https://issuer.test", who, null, token);
  const revoke = (a, epoch, session = a.session_id) => asActor(user, a.account_id, epoch,
    (c) => c.query("select * from app.revoke_other_sessions($1)", [session]));
  return { d, user, migrate, shadow, contract, login, revoke };
}

test("J single epoch keeps the current session and isolates a second account", async (t) => {
  const { d, user, migrate, shadow, contract, login, revoke } = await beforeEpoch(t);
  const original = await contract();
  await migrate("up");
  assert.deepEqual(await shadow(), []);
  assert.deepEqual(await contract(), original);
  const mine = tok(), other = tok(), theirs = tok();
  const a = await login("first", mine);
  await login("first", other);
  const b = await login("second", theirs);
  const denied = { code: "42501", message: "revoke refused: session is not current" };
  await assert.rejects(revoke(a, 1, b.session_id), denied);
  const ended = await login("second");
  await asActor(user, b.account_id, 1, (c) => c.query("select app.end_session($1)", [ended.session_id]));
  await assert.rejects(revoke(ended, 1), denied);
  const expired = await login("second");
  await asAuth(d, "update app.sessions set expires_at=now() where id=$1", [expired.session_id]);
  await assert.rejects(revoke(expired, 1), denied);
  assert.deepEqual((await revoke(a, 1)).rows, [{ revoked: 1, generation: "2" }]);
  await assert.rejects(revoke(a, 1), denied);
  const visible = async (id, epoch) => (await asActor(user, id, epoch,
    (c) => c.query("select id from app.accounts"))).rows;
  assert.deepEqual(await visible(a.account_id, 1), []);
  assert.deepEqual(await visible(a.account_id, 2), [{ id: a.account_id }]);
  assert.deepEqual(await visible(b.account_id, 1), [{ id: b.account_id }]);
  const active = async (token) => (await q(user, "select session_id, generation from app.session_actor($1)", [h(token)])).rows;
  assert.deepEqual(await active(other), []);
  assert.deepEqual(await active(mine), [{ session_id: a.session_id, generation: "2" }]);
  assert.deepEqual(await active(theirs), [{ session_id: b.session_id, generation: "1" }]);
  assert.equal(await outbox(d, "session.revoked"), 1);
});

test("J single epoch rolls back and upgrades again with an account at epoch two", async (t) => {
  const { d, user, migrate, shadow, contract, login, revoke } = await beforeEpoch(t);
  const original = await contract();
  const a = await login("first");
  const b = await login("second");
  await revoke(a, 1);
  await migrate("up");
  assert.deepEqual(await shadow(), []);
  const epoch = async (account, n) => (await asActor(user, account.account_id, n,
    (c) => c.query("select session_generation from app.accounts"))).rows;
  assert.deepEqual((await migrate("down")).rolled_back, ["0008_single_epoch"]);
  assert.deepEqual(await contract(), original);
  assert.deepEqual(await shadow(), [{ attnotnull: true, type: "bigint" }]);
  assert.deepEqual(await epoch(a, 2), [{ session_generation: "2" }]);
  assert.deepEqual(await epoch(b, 1), [{ session_generation: "1" }]);
  assert.deepEqual(await epoch(await login("third"), 1), [{ session_generation: "1" }]);
  await assert.rejects(asAuth(d, "update app.accounts set session_generation=0"), { code: "23514" });
  await revoke(a, 2);
  assert.deepEqual(await epoch(a, 3), [{ session_generation: "3" }]);
  assert.deepEqual((await migrate("up")).ran, ["0008_single_epoch"]);
  assert.deepEqual(await shadow(), []);
  assert.deepEqual((await revoke(a, 3)).rows, [{ revoked: 0, generation: "4" }]);
});

test("J single epoch refuses a rollback with a missing epoch", async (t) => {
  const { d, migrate, shadow } = await beforeEpoch(t);
  await migrate("up");
  assert.deepEqual(await shadow(), []);
  await asAuth(d, "insert into app.accounts (issuer,subject) values ('https://issuer.test','missing')");
  await assert.rejects(migrate("down"), {
    stderr: 'migrate down refused: column "session_generation" of relation "accounts" contains null values\n',
  });
  assert.deepEqual(await shadow(), []);
  assert.deepEqual((await migrate("up")).ran, []);
});
