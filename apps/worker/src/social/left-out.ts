// VD-509.01, VD-510.10: many accounts on the same few phones move no public number. A phone with more accounts than a family has
// is crowded. An account counts when it was the first on one of its phones or has one that is not crowded; the others stand in
// left_out, their marks are kept and shown to themselves, and nobody is told.
import { alone, passed, type Work } from "./counts";

const FAMILY = 5;
const SINCE = "select passed_at::text as since from app.count_passes where name = 'ring'";
// Only who shares a phone with a sign-in since then can change. The seconds before are looked at again, so a like that was on its
// way while the list changed is put right by the next look. That time is a parameter of its own, so the database knows how
// little it has to read.
const JUDGE = `with people as materialized (
    select distinct account_id from app.sessions where device_hash in (
      select device_hash from app.sessions where created_at > coalesce($1::timestamptz, '-infinity') - interval '10 seconds')),
  judged as materialized (
    select p.account_id, bool_and(phone.crowded and phone.first <> p.account_id) as out
      from people p join app.sessions s using (account_id) cross join lateral (
        select count(*) > ${String(FAMILY)} as crowded, (array_agg(x.account_id order by x.since, x.account_id))[1] as first
          from (select account_id, min(known_since) as since from app.sessions where device_hash = s.device_hash group by 1) x) phone
      group by 1),
  listed as (insert into app.left_out (account_id, reason) select account_id, 'ring' from judged where out on conflict do nothing),
  back as (delete from app.left_out l using judged j where l.account_id = j.account_id and l.reason = 'ring' and not j.out)
  update app.marks m set counted = not j.out from judged j where m.account_id = j.account_id and m.counted = j.out`;

/** Looks at the sign-ins since the last look. It comes before each fold, so what it takes back is in the same counts. */
export async function leaveOut(work: Work): Promise<void> {
  await work(async (c) => {
    if (!(await alone(c))) return;
    const { rows } = await c.query<{ since: string }>(SINCE);
    await c.query(JUDGE, [rows[0]?.since]);
    await passed(c, "ring");
  });
}
