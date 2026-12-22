// VD-703.06: whichever comes first, the release, the hold or the end of a conversion, a held thing is not public at the end and
// every folder that anybody could have seen has its purge order. Both doors of a release: the creator's own and the timed one.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, test } from "node:test";
import { releaseDue } from "../dist/src/release.js";
import { served } from "../../../db/test/safety-api.ts";
import { owned } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("holdsrace", { RATE_LIMIT_PER_MIN: "1000000" });
after(close);

/** Writes down each folder that a viewer could be given, at the moment it could. */
const WITNESS = `create table public.shown_folders (episode_id uuid, package text);
  create function public.see() returns trigger language plpgsql security definer as $$
  begin
    insert into public.shown_folders select e.id, m.package from app.episodes e join app.dramas d on d.id = e.drama_id join app.media_assets m on m.id = e.media_id
      where d.id = case tg_table_name when 'dramas' then new.id else (to_jsonb(new) ->> 'drama_id')::uuid end
        and e.state = 'published' and not e.held and d.state = 'published' and not d.held and m.state = 'ready';
    return null;
  end $$;
  create trigger zz_see after insert or update on app.episodes for each row execute function public.see();
  create trigger zz_see after insert or update on app.dramas for each row execute function public.see();
  create trigger zz_see after update on app.media_assets for each row execute function public.see()`;

/** A second file for the first episode, read by the judge and packed. @param {import("../../../db/test/safety-kit.ts").Drama} d */
const newer = async (d) => {
  const file = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, reason, sha256, package, digest, manifest)
    values ($1, $2, $3, 'episode', 1, '{x}', 'm/' || gen_random_uuid(), 'review', 'SAFETY_REVIEW', encode(sha256(gen_random_uuid()::text::bytea), 'hex'),
      replace(gen_random_uuid()::text, '-', ''), repeat('c', 64), '{}') returning id, sha256`;
  const [made] = await db.admin(file, [d.owner, d.id, d.episodes[0]]);
  return made ?? {};
};
const DUE =
  "update app.episodes set state = 'scheduled', release_at = now() - interval '1 second' where id = $1";
const pause = () => new Promise((done) => setTimeout(done, randomInt(12)));
const LEFT = `select count(*)::int as n from app.episodes e join app.dramas d on d.id = e.drama_id
  where e.state = 'published' and not e.held and d.state = 'published' and not d.held`;
const ORDERED = `select count(distinct s.package)::int as shown, count(distinct s.package) filter (where not exists (select from app.outbox_events o
    where o.topic = 'edge.purge' and o.payload -> 'moves' ? s.package))::int as missing from public.shown_folders s`;

test("500 races of a release against a hold with a conversion ending between them: 0 public, 0 orders missing, nobody loses a turn", async () => {
  await db.admin(WITNESS);
  const staff = await db.person();
  /** @type {string[]} */
  const lost = [];
  /** @param {() => Promise<unknown>} work */
  const noted = async (work) => {
    await pause();
    await work().catch((/** @type {unknown} */ e) => {
      lost.push(e instanceof Error && "code" in e ? String(e.code) : String(e));
    });
  };
  for (let round = 0; round < 500; round++) {
    const { d, owner } = await owned(db, 0);
    const [episode, file] = [d.episodes[0], await newer({ ...d, owner: owner.id })];
    const [kind, target] = round % 2 === 0 ? ["episode", episode] : ["drama", d.id];
    const timed = round % 4 < 2;
    if (timed) await db.admin(DUE, [episode]);
    const release = async () => {
      if (timed) return releaseDue(db.workers, "w-release");
      const answer = await call(`POST /dramas/${d.id}/episodes/release`, { from: 1 }, owner);
      if (answer.status >= 500) lost.push(String(answer.status));
      return answer;
    };
    const hold = "select app.restrict($1, $2, 'hold', 'match', 'copyright', null)";
    const pass = "select app.decide_media($1, $2, 'pass', $3)";
    await Promise.all([
      noted(release),
      noted(() => db.worker(hold, [kind, target])),
      noted(() => db.worker(pass, [file.id, file.sha256, staff.id])),
    ]);
  }
  assert.deepEqual(lost, []);
  assert.deepEqual(await db.admin(LEFT), [{ n: 0 }]);
  const [orders] = await db.admin(ORDERED);
  assert.ok(
    Number(orders?.shown) > 50,
    `${String(orders?.shown)} folders were public for a moment`,
  );
  assert.equal(orders?.missing, 0);
});
