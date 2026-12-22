// What the tests of the web pages share: dramas with a cover and share codes, as an API and an edge show them. Test data only.
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Api } from "../../apps/api/dist/test/harness.js";
import { admin, boot, type Json, newAccount, newDrama, rowOf, rowsOf } from "./drama-lab.ts";
import { type EdgeEnv, folder } from "./edge-lab.ts";

const run = promisify(execFile);
/** What the owner will set: the web host and the app's name in the store. */
export const WEB = { WEB_ORIGIN: "https://tribe.example", APP_ID: "dev.tribe.local" };
export const PAGE = "/api/v1/public/web/s/";

/** One picture in a folder of the edge. */
async function picture(at: string, name: string, size: string): Promise<void> {
  await mkdir(join(folder, at), { recursive: true });
  const card = `testsrc2=size=${size}`;
  const out = join(folder, at, name);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", card, "-frames:v", "1", out]);
}

const PLAIN = {
  title: "Rang",
  synopsis: "",
  language: "hi",
  rating: "U",
  released: 8,
  drafts: 0,
  state: "published",
};
export interface WebDrama {
  id: string;
  owner: string;
  code: string;
  cover: string;
  episodes: { id: string; number: number; package: string; code: string }[];
}
/** The codes of a drama: under 0 its own, under a number that of the episode. */
async function codesOf(drama: string): Promise<Map<number, string>> {
  const rows: Json[] = await rowsOf(
    `select coalesce(e.number, 0) as number, s.code from app.share_codes s left join app.episodes e on e.id = s.episode_id
     where s.drama_id = $1`,
    [drama],
  );
  return new Map(rows.map((row) => [Number(row.number), String(row.code)]));
}
/** A drama with a cover in three sizes, the wide one for links among them. */
export async function webDrama(wanted: Partial<typeof PLAIN> = {}): Promise<WebDrama> {
  const { title, synopsis, language, rating, ...more } = { ...PLAIN, ...wanted };
  const owner = await newAccount();
  const drama = await newDrama(owner.id, more);
  await admin.query(
    `insert into app.handles (handle, channel_id, current)
     select 'c' || left(replace(gen_random_uuid()::text, '-', ''), 20), id, true from app.channels where owner_id = $1`,
    [owner.id],
  );
  const { id, package: cover } = await rowOf(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
     values ($1, $2, 'cover', 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64), replace(gen_random_uuid()::text, '-', ''),
       repeat('b', 64), '{"v": 1, "sizes": [270, 360, 720, 1080], "share": "wide.jpg"}') returning id, package`,
    [owner.id, drama.id],
  );
  await admin.query(
    `update app.dramas set cover_id = $2, title = $3, synopsis = $4, language = $5, rating = $6,
       descriptors = case when $6 = 'UA16' then '{violence}'::text[] else '{}' end where id = $1`,
    [drama.id, id, title, synopsis, language, rating],
  );
  if (more.state === "published")
    await admin.query("insert into app.share_codes (drama_id) values ($1) on conflict do nothing", [
      drama.id,
    ]);
  const at = ["c", drama.id, cover].join("/");
  await picture(at, "360.jpg", "360x640");
  await picture(at, "720.jpg", "720x1280");
  await picture(at, "wide.jpg", "1200x630");
  const codes = await codesOf(drama.id);
  const episodes = drama.episodes.map((e: Json) => ({ ...e, code: codes.get(e.number) ?? "" }));
  return { id: drama.id, owner: owner.id, code: codes.get(0) ?? "", cover, episodes };
}

export const webApi = (edge: EdgeEnv, more: Record<string, string> = {}): Promise<Api> =>
  boot({ ...edge, ...WEB, ...more });

/** What the page tells its script. */
export function toldIn(page: string): Json {
  const block = /<script type="application\/json" id="told">(.*?)<\/script>/su.exec(page)?.[1];
  return JSON.parse(block ?? "null");
}
/** Files of one package at the edge: what a player asks for, one after the other. */
export const KINDS = [
  "master.m3u8",
  "360/index.m3u8",
  "360/init.mp4",
  "360/000.m4s",
  "captions/hi.vtt",
];
