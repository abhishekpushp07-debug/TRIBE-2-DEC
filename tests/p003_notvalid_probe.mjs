// P003 NOT VALID -> VALIDATE helper probe on a clone (as migrator). Usage: node p003_notvalid_probe.mjs <clone>
import pg from "/app/node_modules/pg/lib/index.js";
import { addCheckNotValid, addForeignKeyNotValid } from "/app/db/sql-helpers.mjs";
import { urls } from "/app/db/testdb.mjs";
const c = new pg.Client({ connectionString: urls(process.argv[2]).migrator }); await c.connect();
const out = {};
await c.query("create table _spine_probe.nv (id uuid primary key default gen_random_uuid(), n int, account_id uuid); insert into _spine_probe.nv(n) values (-1),(5)");
const [s1, s2] = addCheckNotValid("_spine_probe.nv", "nv_n_pos", "n > 0");
await c.query(s1); out.step1 = "ok with violating old row";
try { await c.query("insert into _spine_probe.nv(n) values (-3)"); out.new_bad_row = "accepted (BUG)"; } catch (e) { out.new_bad_row = "refused " + e.code; }
try { await c.query(s2); out.step2 = "validated (BUG)"; } catch (e) { out.step2 = "refused " + e.code; }
await c.query("delete from _spine_probe.nv where n <= 0"); await c.query(s2); out.step2_after_fix = (await c.query("select convalidated from pg_constraint where conname='nv_n_pos'")).rows[0].convalidated;
const [f1, f2] = addForeignKeyNotValid("_spine_probe.nv", "nv_account_fk", "account_id", "_spine_probe.accounts(id)"); await c.query(f1); await c.query(f2); out.fk = "ok";
try { addCheckNotValid("x; drop table y", "c", "true"); out.ident_guard = "none"; } catch { out.ident_guard = "rejects bad identifiers"; }
try { addForeignKeyNotValid("_spine_probe.nv", "c2", "account_id", "x(id); drop table _spine_probe.nv; --"); out.ref_guard = "none: ref is interpolated unchecked"; } catch { out.ref_guard = "rejects"; }
await c.query("drop table _spine_probe.nv"); await c.end();
console.log(JSON.stringify(out));
