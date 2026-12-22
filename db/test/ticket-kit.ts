// What the tests of the creators' questions share: a creator with a drama, and the calls of both sides.
import { randomUUID } from "node:crypto";
import type { Served } from "./safety-api.ts";
import { type Answer, type Drama, type Person, type Row, owned } from "./safety-kit.ts";

export interface Creator extends Person {
  d: Drama;
  /** The episode with this number. */
  episode: (number: number) => string;
  /** One question. Without more it is about the second episode. */
  ask: (more?: object, key?: string) => Promise<Answer>;
}
export const WORDS = "मेरा एपिसोड क्यों रुका है? 98765 43210";
/** A creator whose drama has eight episodes; the first six are out. */
export async function creator({ db, call }: Served): Promise<Creator> {
  const { d, owner } = await owned(db, await db.drama(6, 8));
  const episode = (number: number) => d.episodes[number - 1] ?? "";
  const about = { kind: "episode", reason: "SAFETY_REVIEW", text: WORDS, language: "hi" };
  return {
    ...owner,
    d,
    episode,
    ask: (more = {}, key = randomUUID()) =>
      call(
        "POST /me/studio/tickets",
        { ...about, id: episode(2), ...more },
        { token: owner.token, key },
      ),
  };
}
/** Plans a draft for `ms` from now and gives its time. */
export async function plan({ db }: Served, episode: string, ms: number): Promise<number> {
  const at = Date.now() + ms;
  const sql = "update app.episodes set state = 'scheduled', release_at = $2 where id = $1";
  await db.admin(sql, [episode, new Date(at)]);
  return at;
}
export const HOUR = 3_600_000;
export const time = (value: unknown): number => new Date(String(value)).getTime();
/** One staff member takes a ticket and answers it. */
export async function answer(
  { call }: Served,
  staff: Person,
  { id, version = 1, ...more }: Row,
): Promise<Answer> {
  const taken = await call(`POST /staff/tickets/${String(id)}/claim`, { version }, staff);
  const words = { text: "हमने देख लिया।", language: "hi", ...more };
  const body = { version: taken.body.version, ...words };
  return call(`POST /staff/tickets/${String(id)}/answer`, body, staff);
}
