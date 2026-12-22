// People with two phones, crowds and lost answers for the tests of VD-509 to VD-511.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { request } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { at, type Drama, items, type Json, type Person, World } from "./social-world.ts";

export const counting = await import("../../apps/worker/dist/src/social/counts.js");
/** One part of the worker's social lane; an assertion fails while it is not written. */
const part = (name: string): URL => {
  const file = new URL(`../../apps/worker/dist/src/social/${name}.js`, import.meta.url);
  assert.ok(existsSync(file), `the worker has ${name}`);
  return file;
};
/** What the loop does before each fold. */
export async function leaveOut(w: World): Promise<void> {
  const { leaveOut: step }: typeof import("../../apps/worker/dist/src/social/left-out.js") =
    await import(part("left-out").href);
  await step(w.work);
}

/** One person, signed in on two phones: a session each. */
export async function twoPhones(w: World): Promise<[Person, Person]> {
  const name = randomUUID();
  return [await w.person(name), await w.person(name)];
}
/** The public numbers of up to 49 targets when all is counted. The id of nothing makes each question a new one: no copy answers. */
export async function publicCounts(w: World, ids: readonly string[]): Promise<Json[]> {
  await counting.foldCounts(w.work);
  const read = await w.call(`GET /api/v1/public/counts?ids=${[...ids, randomUUID()].join(",")}`);
  return items(read.body);
}
/** One public number of one target. */
export async function publicNumber(w: World, id: string, name = "likes"): Promise<Json> {
  const [card = null] = await publicCounts(w, [id]);
  return at(card, name);
}
type Tell = (message: string, fields: Record<string, unknown>) => void;
/** One look at whether the counts stand still. */
export async function still(w: World, report: Tell): Promise<void> {
  const { tellStill }: typeof import("../../apps/worker/dist/src/social/still.js") = await import(
    part("still").href
  );
  await tellStill(w.work, report);
}
export const times = <T>(count: number, make: (n: number) => T): T[] =>
  Array.from({ length: count }, (_, n) => make(n));
export const pick = <T>(from: readonly T[]): T => {
  const one = from[Math.floor(Math.random() * from.length)];
  if (one === undefined) throw new Error("nothing to pick from");
  return one;
};

/** A drama of somebody new, and its first episode. */
export async function story(w: World, episodes = 1): Promise<Drama & { episode: string }> {
  const drama = await w.drama(await w.named(), episodes);
  return { ...drama, episode: drama.episodes[0] ?? "" };
}
/** One more episode of a drama, out now or planned for tomorrow. Returns its id. */
export async function release(
  w: World,
  { id, number, state = "published" }: { id: string; number: number; state?: string },
): Promise<string> {
  const made = await w.admin.query<{ id: string }>(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at, release_at)
       select $1, owner_id, $2, $3, case $3 when 'published' then now() end, now() + interval '1 day' from app.dramas where id = $1 returning id`,
    [id, number, state],
  );
  return made.rows[0]?.id ?? "";
}

/** Sends a request whose answer never arrives: the line drops at once, or when the answer comes. */
export async function lost(w: World, route: string, who: Person): Promise<void> {
  const [method = "GET", path = "/"] = route.split(" ");
  const headers = { authorization: `Bearer ${who.token}` };
  const sent = request(new URL(path, w.api.url), { method, headers, agent: false });
  sent.on("error", () => null);
  const moment = Math.random() < 0.5 ? "finish" : "response";
  const heard = once(sent, moment);
  sent.end();
  await heard;
  sent.destroy();
  await sleep(20); // the phone notices, and what the server has begun is done
}

/** Accounts without a phone that all set the same mark on one target, in one statement. Returns their ids. */
export async function crowd(
  w: World,
  { target, kind, size }: { target: string; kind: "like" | "save" | "follow"; size: number },
): Promise<string[]> {
  const made = await w.admin.query<{ id: string }>(
    `with people as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $3::int) returning id),
       epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people)
     insert into app.marks (account_id, target_id, kind, alerts) select id, $1::uuid, $2::text, case when $2 = 'follow' then 'all' end from people
       returning account_id as id`,
    [target, kind, size],
  );
  return made.rows.map((row) => row.id);
}

/** Every item of a list, read page by page to its end. */
export async function whole(w: World, path: string, who: Person): Promise<Json[]> {
  const all: Json[] = [];
  let after = "";
  do {
    const page = await w.call(`GET ${path}${after}`, who);
    all.push(...items(page.body));
    const next = at(page.body, "next");
    after = typeof next === "string" ? `?after=${encodeURIComponent(next)}` : "";
  } while (after !== "");
  return all;
}
