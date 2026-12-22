// Phones, releases and push workers for the tests of VD-519 to VD-521.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pushPage } from "../../apps/worker/dist/src/social/push.js";
import type { PushMessage, PushSender } from "../../apps/worker/dist/src/social/sender.js";
import { type Person, word, World } from "./social-world.ts";

/** "new,old", as PUSH_TOKEN_KEYS holds them. */
export const KEYS = [randomBytes(32), randomBytes(32)]
  .map((key) => key.toString("base64url"))
  .join(",");
/** A moment of a day in India. */
export const india = (day: number, time: string): Date =>
  new Date(`2027-03-${String(day).padStart(2, "0")}T${time}:00+05:30`);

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

const ENVELOPE = ["to", "tag", "until"];
/** What a message says to the person, without what the phone checks before it shows it. */
export const said = ({ data }: PushMessage): Record<string, string | number | object | null> =>
  Object.fromEntries(Object.entries(data).filter(([name]) => !ENVELOPE.includes(name)));

export class Phones {
  readonly w: World;
  readonly creator: Person;
  #number = 5;
  #comment: string | null = null;
  private constructor(w: World, creator: Person) {
    this.w = w;
    this.creator = creator;
  }
  static async open(
    tag: string,
    table = "app.devices",
    env: Record<string, string> = {},
  ): Promise<Phones> {
    const w = await World.open(tag, table, { PUSH_TOKEN_KEYS: KEYS, ...env });
    return new Phones(w, await w.person());
  }

  /** A phone of someone who allows messages. */
  async phone(me: Person, zone = "Asia/Kolkata"): Promise<{ id: string; token: string }> {
    const token = `test-address-${randomUUID()}`;
    const made = await this.w.call("PUT /api/v1/me/devices", me, { token, zone });
    assert.equal(made.status, 200, made.text);
    await this.says(me, "messages", true);
    return { id: word(made.body, "id"), token };
  }
  /** What a person allows from now on. */
  async says(
    me: Pick<Person, "id">,
    purpose: "messages" | "suggestions",
    given: boolean,
  ): Promise<void> {
    await this.w.admin.query(
      "insert into app.consents (account_id, purpose, given, edition, locale, said_at) values ($1, $2, $3, 1, 'en', now())",
      [me.id, purpose, given],
    );
  }
  /** One comment of a stranger under an episode of the creator, for entries about a comment. */
  async comment(): Promise<string> {
    if (this.#comment !== null) return this.#comment;
    const { id, episodes } = await this.w.drama(this.creator, 1);
    await this.w.admin.query("update app.releases set push = 'skipped' where drama_id = $1", [id]);
    this.#comment = await this.w.said(await this.w.named(), episodes[0] ?? "", "What a scene");
    return this.#comment;
  }
  /** Someone who follows dramas, with a phone. */
  async fan(dramas: string[], zone?: string): Promise<{ me: Person; id: string; token: string }> {
    const me = await this.w.person();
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
  /** Forgets every phone, follow and waiting alert of the tests before. */
  async clear(): Promise<void> {
    for (const table of ["devices", "marks", "push_sends", "push_people"])
      await this.w.admin.query(`delete from app.${table}`);
    await this.w.admin.query("update app.inbox set ring_at = null where ring_at is not null");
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
