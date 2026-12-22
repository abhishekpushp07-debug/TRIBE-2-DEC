// A moved clock for the push tests (VD-520, VD-521): entries of the inbox at any moment, people by the thousand, and a run
// that jumps from one due moment to the next.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sealAddress } from "../../packages/policy/dist/address.js";
import type { PushMessage, PushSender } from "../../apps/worker/dist/src/social/sender.js";
import { pushPage } from "../../apps/worker/dist/src/social/push.js";
import { KEYS, type Phones } from "./social-phones.ts";
import type { Person } from "./social-world.ts";

export const EDGE = "https://edge.test";
const MINUTE = 60_000;
export const later = (from: Date, minutes: number): Date =>
  new Date(from.getTime() + minutes * MINUTE);

export interface Entry {
  kind: "reply" | "mention" | "heart" | "premiere" | "sign_in";
  /** When it happened; a premiere's reminder rings then. */
  at: Date;
  /** A premiere's episode and the end of its reminder's use. */
  episode?: string;
  due?: Date;
  key?: string;
}
const ENTER = `insert into app.inbox (account_id, kind, event_key, comment_id, episode_id, created_at, ring_at, due_at)
  select $1, x.kind, x.key, case when x.kind in ('reply', 'mention', 'heart') then $2::uuid end, x.episode, x.at,
    case x.kind when 'premiere' then x.at end, x.due
  from unnest($3::text[], $4::text[], $5::uuid[], $6::timestamptz[], $7::timestamptz[]) x(kind, key, episode, at, due) returning id`;

/** What the platform puts into one person's inbox. Replies, mentions and hearts are about one and the same comment. */
export async function enter(p: Phones, who: string, entries: Entry[]): Promise<string[]> {
  const comment = await p.comment();
  const values = [
    entries.map((x) => x.kind),
    entries.map((x) => x.key ?? `${x.kind}:${randomUUID()}`),
    entries.map((x) => x.episode ?? null),
    entries.map((x) => x.at),
    entries.map((x) => x.due ?? null),
  ];
  const made = await p.w.work((c) => c.query<{ id: string }>(ENTER, [who, comment, ...values]));
  return made.rows.map((row) => row.id);
}

/** Statements past the guards of the catalogue and the media lane. */
export async function past(p: Phones, ...statements: [string, unknown[]][]): Promise<void> {
  await p.w.admin.query("set session_replication_role = replica");
  for (const [sql, values] of statements) await p.w.admin.query(sql, values);
  await p.w.admin.query("set session_replication_role = origin");
}
/** A planned episode with a premiere: its id, and what makes it come out at its start. */
export async function premiere(
  p: Phones,
  drama: string,
  start: Date,
): Promise<{ id: string; live: () => Promise<void> }> {
  const id = randomUUID();
  await past(
    p,
    [
      `insert into app.episodes (id, drama_id, owner_id, number, state, release_at) values ($1, $2, $3, 80, 'scheduled', $4)`,
      [id, drama, p.creator.id, start],
    ],
    ["insert into app.premieres (episode_id, owner_id) values ($1, $2)", [id, p.creator.id]],
  );
  const live = () =>
    past(
      p,
      ["update app.episodes set state = 'published', published_at = $2 where id = $1", [id, start]],
      [
        "insert into app.releases (episode_id, drama_id, released_at) values ($1, $2, $3)",
        [id, drama, start],
      ],
    );
  return { id, live };
}

/** The same person, signed in on one more phone. */
export async function again(p: Phones, me: Person): Promise<Person> {
  const token = randomBytes(32).toString("base64url");
  const made = await p.w.admin.query<{ id: string }>(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
     values ($1, 1, $2, $3, now() + interval '1 day') returning id`,
    [me.id, createHash("sha256").update(token).digest(), randomBytes(32)],
  );
  return { id: me.id, session: made.rows[0]?.id ?? "", token };
}

const CROWD = `with people as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $1::int) returning id),
    epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people),
    said as (insert into app.consents (account_id, purpose, given, edition, locale, said_at) select id, 'messages', true, 1, 'en', now() from people),
    live as (insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
      select id, 1, sha256(uuid_send(id)), sha256(uuid_send(id)), now() + interval '10 years' from people returning id, account_id),
    phones as (insert into app.devices (account_id, session_id, token_hash, token_sealed, key_id, zone)
      select account_id, id, sha256(uuid_send(account_id)), $2, $3, $4 from live),
    fans as (insert into app.marks (account_id, target_id, kind, alerts) select id, t, 'follow', 'all' from people, unnest($5::uuid[]) t)
  select id from people`;
/** People by the thousand, each with a phone in one time zone, a yes to messages and the same follows. */
export async function crowd(
  p: Phones,
  count: number,
  [zone, follows]: [string, string[]],
): Promise<string[]> {
  const kept = sealAddress(KEYS, "test-address");
  assert.ok(kept);
  await p.w.admin.query("set session_replication_role = replica");
  const values = [count, kept.sealed, kept.key_id, zone, follows];
  const made = await p.w.admin.query<{ id: string }>(CROWD, values);
  await p.w.admin.query("set session_replication_role = origin");
  await p.w.admin.query("analyze app.marks, app.devices, app.sessions, app.consents");
  return made.rows.map((row) => row.id);
}

const NEXT = `select min(t) as t from (select min(ring_at) from app.inbox where ring_at > $1
    union all select min(line_at) from app.push_people where line_at > $1
    union all select min(again_at) from app.push_sends where again_at > $1) x(t)`;

export interface Sent {
  at: Date;
  device: string;
  tag: string;
  data: PushMessage["data"];
}
/** What the supplier says to a page; null: it is down and takes nothing. */
type Answer = Awaited<ReturnType<PushSender>> | null;
export const taken = (): Answer => ({ dead: [] });
/** One worker on a clock of its own. */
export class Clock {
  readonly sent: Sent[] = [];
  now: Date;
  supplier: (messages: PushMessage[]) => Answer | Promise<Answer> = taken;
  readonly #p: Phones;
  constructor(p: Phones, now: Date) {
    this.#p = p;
    this.now = now;
  }

  /** Everything that goes out up to a moment. */
  async to(end: Date): Promise<void> {
    while (this.now <= end) {
      const wait = await this.#page();
      if (wait === null) {
        const next = await this.#p.w.admin.query<{ t: Date | null }>(NEXT, [this.now]);
        const [{ t } = { t: null }] = next.rows;
        if (t === null || t > end) break;
        this.now = t;
      } else this.now = new Date(this.now.getTime() + wait);
    }
    this.now = end;
  }
  /** One page. A page the supplier refuses costs a second, as in the worker's loop. */
  async #page(): Promise<number | null> {
    const refusal = new Error("the supplier took nothing");
    const send: PushSender = async (messages) => {
      const answer = await this.supplier(messages);
      if (answer === null) throw refusal;
      const out = new Set([...answer.dead, ...(answer.later ?? [])]);
      for (const { device, tag, data } of messages)
        if (!out.has(device)) this.sent.push({ at: this.now, device, tag, data });
      return answer;
    };
    try {
      return await pushPage({ work: this.#p.w.work, send, keys: KEYS, edge: EDGE }, this.now);
    } catch (error) {
      if (error !== refusal) throw error;
      return 1000;
    }
  }
}

/** The hour and the day on the wall of a zone. */
export function wall(at: Date, zone: string): { hour: number; day: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, value]),
  );
  const { year = "", month = "", day = "", hour = "", minute = "" } = parts;
  return { hour: Number(hour), day: `${year}-${month}-${day}`, time: `${hour}:${minute}` };
}
/** How many events a message tells: one, or what its line counts. */
export function told(data: PushMessage["data"]): number {
  if (data.kind !== "digest") return 1;
  return Object.values(data.counts).reduce((sum, n) => sum + n, 0);
}
