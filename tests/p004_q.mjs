// P004 helper: run one SQL as app_worker (worker_id + job_kind bound) on the clone; prints JSON rows.
// usage: . tests/p004_env.sh && node tests/p004_q.mjs "<sql>" [job_kind]
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.CL_WORKER }); await c.connect();
await c.query("begin"); await c.query("select set_config('try.worker_id','t1-verify',true), set_config('try.job_kind',$1,true)", [process.argv[3] || "probe.deliver"]);
const r = await c.query(process.argv[2]); await c.query("commit"); console.log(JSON.stringify(r.rows)); await c.end();
