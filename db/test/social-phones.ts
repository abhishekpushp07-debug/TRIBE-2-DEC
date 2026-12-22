// Phones, releases and push workers for the tests of VD-519 to VD-521.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pushPage } from "../../apps/worker/dist/src/social/push.js";
import type { PushMessage, PushSender } from "../../apps/worker/dist/src/social/sender.js";
import { sealAddress } from "../../packages/policy/dist/address.js";
import { type Person, word, World } from "./social-world.ts";

/** "new,old", as PUSH_TOKEN_KEYS holds them. */
export const KEYS = [randomBytes(32), randomBytes(32)]
  .map((key) => key.toString("base64url"))
  .join(",");
/** A moment of a day in India. */
export const india = (day: number, time: string): Date =>
  new Date(`2027-03-${String(day).padStart(2, "0")}T${time}:00+05:30`);

/** What a push is about. A decision about the creator's work names neither. */
export const about = ({ data }: PushMessage): { drama?: string; episode?: string } =>
  "drama_id" in data ? { drama: data.drama_id, episode: data.episode_id } : {};

/** A supplier that answers after a while, and what it took. */
export function supplier(ms = 0): { sent: PushMessage[]; send: PushSender } {
  const sent: PushMessage[] = [];
  const send: PushSender = async (messages) => {
    await sleep(ms);
    sent.push(...messages);
    return { dead: [] };
  };
  return { sent, send };
}

/** People with a phone who follow a drama and said yes to messages, all made at once. */
export async function followers(w: World, keys: string, crowd: [string, number]): Promise<void> {
  const kept = sealAddress(keys, "test-address");
  assert.ok(kept);
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    `with people as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $2::int) returning id),
       epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people),
       live as (insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
         select id, 1, sha256(uuid_send(id)), sha256(uuid_send(id)), now() + interval '10 years' from people returning id, account_id),
       phones as (insert into app.devices (account_id, session_id, token_hash, token_sealed, key_id, zone)
         select account_id, id, sha256(uuid_send(account_id)), $3, $4, 'Asia/Kolkata' from live),
       said as (insert into app.consents (account_id, purpose, given, edition, locale, said_at) select id, 'messages', true, 1, 'hi', now() from people)
     insert into app.marks (account_id, target_id, kind, alerts) select id, $1::uuid, 'follow', 'all' from people`,
    [...crowd, kept.sealed, kept.key_id],
  );
  await w.admin.query("set session_replication_role = origin");
  await w.admin.query("analyze app.marks, app.devices, app.sessions, app.consents");
}

export class Phones {
  readonly w: World;
  readonly creator: Person;
  #number = 5;
  private constructor(w: World, creator: Person) {
    this.w = w;
    this.creator = creator;
  }
  static async open(tag: string): Promise<Phones> {
    const w = await World.open(tag, "app.devices", { PUSH_TOKEN_KEYS: KEYS });
    return new Phones(w, await w.person());
  }

  async phone(me: Person, zone = "Asia/Kolkata"): Promise<{ id: string; token: string }> {
    const token = `test-address-${randomUUID()}`;
    const made = await this.w.call("PUT /api/v1/me/devices", me, { token, zone });
    assert.equal(made.status, 200, made.text);
    return { id: word(made.body, "id"), token };
  }
  /** Someone who follows dramas, with a phone. */
  async fan(dramas: string[], zone?: string): Promise<{ me: Person; id: string; token: string }> {
    const me = await this.w.person();
    await this.w.admin.query(
      "insert into app.consents (account_id, purpose, given, edition, locale, said_at) values ($1, 'messages', true, 1, 'hi', now())",
      [me.id],
    );
    for (const id of dramas) await this.w.call(`PUT /api/v1/me/dramas/${id}/follow`, me);
    return { me, ...(await this.phone(me, zone)) };
  }

  /** Releases one more episode at a moment. */
  async release(drama: string, when: Date): Promise<string> {
    this.#number += 1;
    const id = randomUUID();
    await this.w.admin.query(
      `insert into app.episodes (id, drama_id, owner_id, number, state, published_at) values ($1, $2, $3, $4, 'published', $5)`,
      [id, drama, this.creator.id, this.#number, when],
    );
    await this.w.admin.query("update app.releases set released_at = $2 where episode_id = $1", [
      id,
      when,
    ]);
    return id;
  }
  /** A drama nobody follows yet; only what a test releases from here on is news. */
  async story(): Promise<{ id: string; channel: string; episodes: string[] }> {
    const made = await this.w.drama(this.creator, 5);
    await this.w.admin.query("update app.releases set push = 'skipped' where push <> 'skipped'");
    await this.w.admin.query("update app.push_control set free_at = '-infinity'");
    return made;
  }
  /** Several dramas and one person with a phone who follows them all; nothing of the tests before is left. */
  async follower(count: number): Promise<string[]> {
    await this.clear();
    const dramas: string[] = [];
    for (let n = 0; n < count; n += 1) dramas.push((await this.story()).id);
    await this.fan(dramas);
    return dramas;
  }
  /** One more episode of each drama, all at one moment. */
  async releases(dramas: string[], when: Date): Promise<string[]> {
    const made: string[] = [];
    for (const drama of dramas) made.push(await this.release(drama, when));
    return made;
  }
  /** Forgets every phone and follow of the tests before. */
  async clear(): Promise<void> {
    await this.w.admin.query("delete from app.devices");
    await this.w.admin.query("delete from app.marks");
  }

  /** Everything that may go out from one moment on, for up to an hour. */
  async run(send: PushSender, from: Date): Promise<void> {
    let now = from.getTime();
    for (;;) {
      const wait = await pushPage({ work: this.w.work, send, keys: KEYS }, new Date(now));
      if (wait === null || now > from.getTime() + 3_600_000) return;
      now += wait;
    }
  }
  /** Several workers at once for a while, on a clock that starts at a moment and moves with real time. */
  async workers(count: number, send: PushSender, [from, ms]: [Date, number]): Promise<void> {
    const start = performance.now();
    const gone = () => performance.now() - start;
    const one = async () => {
      while (gone() < ms) {
        const now = new Date(from.getTime() + gone());
        const wait = await pushPage({ work: this.w.work, send, keys: KEYS }, now);
        await sleep(wait ?? 20);
      }
    };
    await Promise.all(Array.from({ length: count }, one));
  }
}
