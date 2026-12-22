// VD-220 through the API: a creator's video goes through the real upload doors into a store, and the conversion leaves what it
// leaves behind. Test data only.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { front } from "@tribe/store/dist/test/front.js";
import {
  ask,
  asWorker,
  atEnd,
  boot,
  type Json,
  newAccount,
  newDrama,
  read,
  rowOf,
  rowsOf,
  type SeededAccount,
  uuid,
} from "./drama-lab.ts";
import { SETTLE } from "./replace-lab.ts";

const door = await front();
atEnd(() => {
  door.close();
  return Promise.resolve();
});
const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
/** An API with an edge and a store. A new process has nothing in its memory: it shows what the database says now. */
export const open = (): ReturnType<typeof boot> => boot({ ...door.env, ...EDGE });
export const api = await open();

export interface Site {
  who: SeededAccount;
  drama: string;
  episodes: string[];
  handle: string;
}
/** A creator with a public name and a drama of eight episodes that are out, and `drafts` more. */
export async function site(drafts = 0): Promise<Site> {
  const who = await newAccount();
  const drama: Json = await newDrama(who.id, { released: 8, drafts });
  const letters = Array.from(randomBytes(12), (byte) => String.fromCodePoint(97 + (byte % 26)));
  const handle = `c_${letters.join("")}`;
  await rowsOf(
    "insert into app.handles (handle, channel_id) select $1, channel_id from app.dramas where id = $2",
    [handle, drama.id],
  );
  const episodes = drama.episodes.map((episode: Json) => String(episode.id));
  return { who, drama: String(drama.id), episodes, handle };
}

/** A creator's own call with a key of its own; `line` is the method and the path below /api/v1/. */
export async function own(
  who: SeededAccount | null,
  line: string,
  body?: object,
): Promise<[number, Json]> {
  const [method = "", path = ""] = line.split(" ");
  const headers = { "idempotency-key": uuid() };
  const r = await ask(api, `${method} /api/v1/${path}`, { ...(who && { who }), headers, body });
  return [r.status, await read(r)];
}
/** How a start names one new video. */
export const video = (episode: string, about: object = {}): object => ({
  kind: "episode",
  episode_id: episode,
  type: "video/mp4",
  bytes: 64,
  why: "picture",
  ...about,
});

/** One new video of an episode, sent as a phone sends it. Its id; from here on the conversion has it. */
export async function upload(
  { who, drama }: Site,
  episode: string,
  about?: object,
): Promise<string> {
  const [status, made] = await own(who, `POST dramas/${drama}/uploads`, {
    files: [video(episode, about)],
  });
  assert.equal(status, 201, JSON.stringify(made));
  const id = String(made.uploads[0].id);
  const file = randomBytes(64);
  const checksum = createHash("sha256").update(file).digest("base64");
  const [, { parts }] = await own(who, `POST uploads/${id}/parts`, {
    parts: [{ number: 1, checksum }],
  });
  const kept = Object.entries<string>(parts[0].headers).filter(
    ([name]) => name !== "content-length",
  );
  const put = await fetch(parts[0].url, { method: "PUT", headers: kept, body: file });
  assert.equal(put.status, 200);
  const [end] = await own(who, `POST uploads/${id}/finish`);
  assert.ok(end < 300);
  return id;
}

/** What the conversion writes at its end, and its last step. "ready" means that viewers get it. */
export async function converted(id: string, ms = 88_000): Promise<string> {
  const { sha256 } = await rowOf(
    `with job as (delete from app.media_jobs where asset_id = $1)
     update app.media_assets set state = 'processing', sha256 = encode(sha256(id::text::bytea), 'hex'), package = replace(gen_random_uuid()::text, '-', ''),
       digest = repeat('c', 64), manifest = '{"v": 1, "card": "new.jpg"}', duration_ms = $2 where id = $1 and state = 'queued' returning sha256`,
    [id, ms],
  );
  const verdict = { verdict: "pass", judge: "test", policy: "p", worst: 0, frames: [] };
  await asWorker("select app.judge_media($1, $2, $3)", [id, sha256, verdict]);
  return String((await asWorker(SETTLE, [id]))[0]?.answer);
}
