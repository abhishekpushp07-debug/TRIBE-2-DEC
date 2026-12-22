// Shared by the tests of appeals and strikes: something decided against a creator, what they read of it, and the second reader.
import assert from "node:assert/strict";
import type { Served } from "./safety-api.ts";
import {
  type Answer,
  type Drama,
  type Lab,
  type Person,
  type Row,
  type Staff,
  owned,
  removal,
  rowsOf,
} from "./safety-kit.ts";

export interface Judged {
  d: Drama;
  owner: Person;
  staff: Staff;
  caseId: string;
}
/** A drama of a creator with a session, removed by a reviewer. */
export async function judged(db: Lab, strike = false): Promise<Judged> {
  const { d, owner } = await owned(db);
  return { ...(await removal(db, { strike, drama: d })), owner };
}
const DRAMA = `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
  values ($1, (select owner_id from app.channels where id = $1), 'T', 'hi', '{family}', 'U', false, 'published', now()) returning id`;
/** One more released drama of the same channel. */
export async function another(db: Lab, d: Drama): Promise<Drama> {
  return { ...d, id: String((await db.admin(DRAMA, [d.channel]))[0]?.id) };
}

/** A case of this kind about a channel, a drama or an episode, taken by this staff member. */
export async function taken(
  db: Lab,
  staff: Staff,
  [kind, id, category]: [string, string, string],
): Promise<string> {
  const opened = await db.as(staff.id, "select app.case_open($1, $2, $3) as id", [
    kind,
    id,
    category,
  ]);
  const caseId = String(opened[0]?.id);
  const [c] = await db.admin("select version from app.cases where id = $1", [caseId]);
  await db.as(staff.id, "select app.case_claim($1, $2)", [caseId, c?.version]);
  return caseId;
}
/** Below nothing: it waits for a second person. */
export async function removed(db: Lab, staff: Staff, caseId: string): Promise<number> {
  const [c] = await db.admin("select version from app.cases where id = $1", [caseId]);
  const decide = "select app.case_decide($1, $2, 'remove', false) as version";
  return Number((await db.as(staff.id, decide, [caseId, c?.version]))[0]?.version);
}

/** The creator's notices as the app reads them, newest first. */
export async function noticesOf({ call }: Served, owner: Person): Promise<Row[]> {
  const answer = await call("GET /me/notices", null, owner);
  assert.equal(answer.status, 200);
  return rowsOf(answer.body.items);
}
/** The newest notice of a kind. */
export async function noticeOf(served: Served, owner: Person, kind: string): Promise<Row> {
  const all = await noticesOf(served, owner);
  const found = all.find((n) => n.kind === kind);
  assert.ok(found, `a notice ${kind}, not only ${all.map((n) => String(n.kind)).join()}`);
  return found;
}
export const appeal = ({ call }: Served, owner: Person, notice: Row): Promise<Answer> =>
  call(`POST /me/notices/${String(notice.id)}/appeal`, { text: "please look again" }, owner);
/** The creator appeals against the newest notice of a kind; the appeal's id. */
export async function appealed(served: Served, owner: Person, kind: string): Promise<string> {
  const answer = await appeal(served, owner, await noticeOf(served, owner, kind));
  assert.equal(answer.status, 201, JSON.stringify(answer.body));
  return String(answer.body.id);
}
/** Another person decides it. */
export async function settled(
  { db, call }: Served,
  id: string,
  result: { outcome: string; rating?: string; descriptors?: string[] },
): Promise<Answer> {
  const answer = await call(
    `POST /staff/appeals/${id}/decide`,
    result,
    await db.staff("reviewer", "senior"),
  );
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return answer;
}

/** A creator with a session, a handle and a released drama that has a link, a like, a follower, a comment and somebody with access. */
export async function known(db: Lab): Promise<{ d: Drama; owner: Person; viewer: Person }> {
  const [{ d, owner }, viewer] = [await owned(db), await db.person()];
  const handle = `h${d.id.replaceAll("-", "").slice(-16)}`;
  await db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    handle,
    d.channel,
  ]);
  await db.admin("insert into app.share_codes (drama_id) values ($1)", [d.id]);
  const mark =
    "insert into app.marks (account_id, target_id, kind, alerts) values ($1, $2, $3, $4)";
  await db.admin(mark, [viewer.id, d.id, "like", null]);
  await db.admin(mark, [viewer.id, d.channel, "follow", "all"]);
  await db.admin(
    `insert into app.target_counts (target_id, metric, n) values ($1, 'likes', 1), ($2, 'follows', 1), ($3, 'comments', 1)`,
    [d.id, d.channel, d.episodes[0]],
  );
  await db.admin(
    `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, plain, state)
     values (uuidv7(), $1, $2, $3, $4, 'So good', 'so gud', 'shown')`,
    [d.episodes[0], d.id, owner.id, viewer.id],
  );
  await db.admin(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', gen_random_uuid()::text)",
    [viewer.id, d.id],
  );
  return { d, owner, viewer };
}
/** Asks for a public page until it answers so, for five seconds at most. */
export async function seen({ call }: Served, path: string, status: number): Promise<Answer> {
  for (let i = 0; ; i++) {
    const answer = await call(`GET /public/${path}`);
    if (answer.status === status || i === 50) return answer;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
