// The places that show a drama as a card (VD-402), and the cards in what they answer.
import { createHash, randomBytes } from "node:crypto";
import { CARD } from "../../apps/api/dist/src/drama/feed/contract.js";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import type { Account, Stage } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";

/** The members of a card in the public contract. */
export const MEMBERS = Object.keys(CARD);

/** The feed's stage with one API for each of these settings, in their order. */
export async function openCards(
  tag: string,
  ...settings: Record<string, string>[]
): Promise<{ app: FeedApp; apis: Api[] }> {
  const apis: Api[] = [];
  const start = async (env: Record<string, string>) => {
    for (const more of settings) apis.push(await startApi({ ...env, ...more }));
    const [first] = apis;
    if (!first) throw new Error("no settings");
    const stop = async () => {
      for (const api of apis) await api.stop();
    };
    return { url: first.url, stop };
  };
  return { app: await FeedApp.open(tag, start, buildFeed), apis };
}

interface Signed {
  base: string;
  file: string;
  query: string;
}
type Nullable<T> = T | null;
export interface Card {
  id: string;
  title: string;
  language: string;
  captions: string[];
  sounds: string[];
  rating: Nullable<string>;
  descriptors: string[];
  ai_made: boolean;
  mark: string;
  released: number;
  planned_episodes: Nullable<number>;
  free_episodes: number;
  views: number;
  cover: Nullable<{ play: Nullable<Signed> }>;
  episode: Nullable<{ play: Nullable<Signed> }>;
  /** These two in a search only. */
  title_other?: Nullable<object>;
  length_ms?: number;
}
const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
const isCard = (value: unknown): value is Card =>
  isObject(value) && "title" in value && "channel" in value;

/** Every card of an answer, wherever it stands in it. */
export function cardsIn(text: string): Card[] {
  const inside = (value: unknown): Card[] => {
    if (isCard(value)) return [value];
    const members: unknown[] = isObject(value) ? Object.values(value) : [];
    return members.flatMap(inside);
  };
  return inside(JSON.parse(text));
}

export interface Known {
  id: string;
  title: string;
  /** The handle of its channel. */
  handle: string;
  /** A drama of another channel in the same language. */
  beside: string;
}
/** The five shared answers that show this drama. */
export const shared = ({ title, handle, beside }: Known): Record<string, string> => ({
  feed: "/api/v1/public/feed?language=hi",
  search: `/api/v1/public/search?${new URLSearchParams({ q: title }).toString()}`,
  shelf: "/api/v1/public/home?language=hi",
  related: `/api/v1/public/dramas/${beside}/related`,
  channel: `/api/v1/public/channels/${handle}`,
});
export const OWN = "/api/v1/me/continue";

/** The card of one drama in each of the six places. `viewer` has watched it. */
export async function sixCards(
  app: FeedApp,
  drama: Known,
  viewer: Account,
): Promise<Record<string, Card | undefined>> {
  const places = Object.entries({ ...shared(drama), own: OWN });
  const read = places.map(async ([place, path]) => {
    const { text } = await app.call(`GET ${path}`, { as: viewer });
    return [place, cardsIn(text).find(({ id }) => id === drama.id)] as const;
  });
  return Object.fromEntries(await Promise.all(read));
}

/** A staff member who may rate and label dramas, with an open session. */
export async function reviewer(s: Stage): Promise<Account> {
  const [{ id }, one, two] = [await s.account(), await s.account(), await s.account()];
  const token = randomBytes(32).toString("base64url");
  await s.seed(
    `with m as (insert into app.staff_members (account_id, name) values ($1::uuid, 't' || replace($1::text, '-', '')) returning account_id),
      r as (insert into app.staff_roles (account_id, role, days, asked_by, approved_by, starts_at, ends_at)
        select account_id, 'reviewer', 30, $3, $4, now(), now() + interval '30 days' from m)
     insert into app.staff_sessions (account_id, token_hash) select account_id, $2 from m`,
    [id, createHash("sha256").update(token).digest(), one.id, two.id],
  );
  return { id, token };
}

/** A finished cover, as the worker writes one. */
export async function cover(s: Stage, drama: string): Promise<void> {
  await s.seed(
    `with m as (insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
       select owner_id, id, 'cover', 1, '{x}', 'k/' || gen_random_uuid(), 'ready', encode(sha256(id::text::bytea), 'hex'),
         replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1,"width":1080,"height":1440,"sizes":[240,480,720]}'
       from app.dramas where id = $1 returning id)
     update app.dramas set cover_id = m.id from m where dramas.id = $1`,
    [drama],
  );
}
