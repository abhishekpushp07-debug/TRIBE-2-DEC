// Free plays from end to end: an API process, and in front of it an edge that keeps its pages and checks every file.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { request } from "node:http";
import type { SeededDrama } from "@tribe/fixtures";
import type { Edge } from "../../scripts/drama/edge-double.ts";
import { freshHandle } from "./drama-api.ts";
import {
  admin,
  ask,
  boot,
  newAccount,
  newDrama,
  read,
  rowsOf,
  type SeededAccount,
} from "./drama-lab.ts";
import {
  type EdgeEnv,
  edgeEnv,
  get,
  openDouble,
  putFiles,
  type Signed,
  type Supplier,
} from "./edge-lab.ts";

export const FIVE = [1, 2, 3, 4, 5];
type Api = Awaited<ReturnType<typeof boot>>;
export interface FreeSite {
  env: EdgeEnv & { EDGE_ORIGIN_KEY: string };
  api: Api;
  edge: Edge;
}
/** An API and its edge. Both know the key with which the edge asks for what only a device after the age step may see. */
export async function freeSite(supplier: Supplier, more = {}): Promise<FreeSite> {
  const own = { ...(await edgeEnv(supplier)), EDGE_ORIGIN_KEY: randomBytes(24).toString("hex") };
  const api = await boot({ ...own, ...more });
  return { env: own, api, edge: await openDouble(own, { api: api.url }) };
}
/** How many requests an API process has answered. */
export const calls = ({ logs }: Api): number =>
  logs.filter((line) => line.includes('"msg":"request"')).length;

/** Its episodes, and the packages of its cover and its trailer. */
export interface Drama extends SeededDrama {
  cover: string;
  trailer: string;
}
export const creator = await newAccount();
const HANDLE = `insert into app.handles (handle, channel_id)
  select $2, id from app.channels where owner_id = $1 on conflict do nothing`;
const DRESS = `with m as (
    insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select owner_id, id, kind, 1, '{x}', 'x/' || gen_random_uuid(), 'ready', repeat('a', 64),
      replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v": 1, "card": "card.jpg"}'
    from app.dramas, unnest('{cover,trailer}'::text[]) kind where id = $1 returning id, kind, package),
  d as (update app.dramas set state = 'published', cover_id = (select id from m where kind = 'cover'),
    trailer_id = (select id from m where kind = 'trailer') where id = $1)
  select (select package from m where kind = 'cover') as cover, (select package from m where kind = 'trailer') as trailer`;
/** A drama everyone can open: its channel has a handle, it has a cover and a trailer, and every episode has its files. */
export async function onShow(more: object = {}): Promise<Drama> {
  const drama = await newDrama(creator.id, { ...more, state: "draft" }); // its release makes the share code
  await admin.query(HANDLE, [creator.id, freshHandle()]);
  const [files] = await rowsOf(DRESS, [drama.id]);
  await putFiles(drama);
  return { ...drama, ...files };
}
/** `count` such dramas, one made after the other. */
export async function manyOnShow(count: number, more: object = {}): Promise<Drama[]> {
  const dramas: Drama[] = [];
  while (dramas.length < count) dramas.push(await onShow(more));
  return dramas;
}
/** An account that may watch the whole drama. */
export async function holderOf(drama: string): Promise<SeededAccount> {
  const who = await newAccount();
  await admin.query(
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', gen_random_uuid()::text)",
    [who.id, drama],
  );
  return who;
}

export interface Play extends Signed {
  file: string;
  expires_at: string;
}
/** The address is null for a UA16 drama in a shared answer; a locked episode has no such member. */
export type Card =
  | { number: number; free: true; play: Play | null }
  | { number: number; free: false; play?: undefined };
/** The episode a list shows of a drama. */
interface First {
  play: Play | null;
}
/** Every member that these tests read in one or another of the public answers. */
export interface Page {
  share: string;
  age_step: boolean;
  released: number;
  missing: number[];
  cover: { play: Play };
  episodes: Card[];
  dramas: { id: string; age_step: boolean; episode: First }[];
}
/** What everyone reads, "dramas/<id>" and the like, from the edge or straight from an API. */
export async function page(at: { url: string }, path: string): Promise<Page> {
  const answer = await fetch(`${at.url}/api/v1/public/${path}`);
  assert.equal(answer.status, 200, path);
  const said: Page = await read(answer);
  return said;
}
export type AgePass = Signed & { expires_at: string };
/** The ticket of a phone that never did the age step, or that does it now. */
export async function phone(
  api: Api,
  grown = false,
): Promise<{ ticket: string; age_pass: AgePass | null }> {
  const body = { age_confirmed: grown };
  return read(await ask(api, "POST /api/v1/viewer/ticket", { body }));
}
/** The age pass of a phone that does the age step now. */
export async function agePass(api: Api): Promise<AgePass> {
  const { age_pass: pass } = await phone(api, true);
  assert.ok(pass, "the step brings an age pass");
  return pass;
}
/** What the edge says about a drama to the holder of an age pass. */
export const grown = (pass: Signed, drama: Drama): ReturnType<typeof get> =>
  get(pass, `dramas/${drama.id}/0`);

/** Whether an address plays: it brings the playlist and a segment, and both are those of this package. */
export async function plays(play: Play | null | undefined, pack?: string): Promise<boolean> {
  if (!play) return false;
  const answers = await Promise.all(
    [play.file, "360/000.m4s"].map(async (file) => {
      const { status, text } = await get(play, file);
      return status === 200 && text === `${String(pack)}:${file}`;
    }),
  );
  return answers.every(Boolean);
}
/** The numbers of the cards that play. */
export async function playing(
  drama: Drama,
  cards: readonly Pick<Card, "number" | "play">[],
): Promise<number[]> {
  const found: number[] = [];
  for (const { number, play } of cards)
    if (await plays(play, drama.episodes[number - 1]?.package)) found.push(number);
  return found;
}
/** The free episodes that play with this age pass. */
export async function playedWith(pass: Signed, drama: Drama): Promise<number[]> {
  const { status, text } = await grown(pass, drama);
  if (status !== 200) return [];
  const said: Page = JSON.parse(text);
  return playing(drama, said.episodes.slice(0, 5));
}

/** One request whose path goes out exactly as it is written; fetch would tidy it first. */
export function raw(base: string, path: string): Promise<{ status: number; bytes: number }> {
  const { hostname, port } = new URL(base);
  return new Promise((ok, no) => {
    const asked = request({ hostname, port, path }, (res) => {
      let bytes = 0;
      res.on("data", (part: Buffer) => (bytes += part.length));
      res.on("end", () => {
        ok({ status: res.statusCode ?? 0, bytes });
      });
    });
    asked.on("error", no).end();
  });
}
