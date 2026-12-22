// The captions of an episode, from the creator's file to what a phone is given: the built API, the real worker process and the
// store's double on the database of the drama tests. Made-up sentences only.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  admin,
  ask,
  asWorker,
  boot,
  type Json,
  newAccount,
  newDrama,
  read,
  type SeededAccount,
} from "./drama-lab.ts";
import { edgeEnv, folder } from "./edge-lab.ts";
import { until } from "./outbox-kit.ts";
import { workerSite } from "./worker-lab.ts";

/** One caption: milliseconds from the start of the episode, and its text. */
export interface Line {
  start_ms: number;
  end_ms: number;
  text: string;
}
/** An episode of a drama. */
export interface Place {
  drama: string;
  episode: string;
}
export interface Answer {
  status: number;
  body: Json;
}

/** The same small talk in every language of the catalogue. */
export const SENTENCES: Readonly<Record<string, string>> = {
  hi: "नमस्ते, आज बारिश होगी।",
  en: "Hello, it will rain today.",
  bn: "নমস্কার, আজ বৃষ্টি হবে।",
  te: "నమస్కారం, ఈ రోజు వర్షం పడుతుంది.",
  mr: "नमस्कार, आज पाऊस पडेल.",
  ta: "வணக்கம், இன்று மழை பெய்யும்.",
  ur: "السلام علیکم، آج بارش ہوگی۔",
  gu: "નમસ્તે, આજે વરસાદ પડશે.",
  kn: "ನಮಸ್ಕಾರ, ಇಂದು ಮಳೆ ಬರುತ್ತದೆ.",
  or: "ନମସ୍କାର, ଆଜି ବର୍ଷା ହେବ।",
  ml: "നമസ്കാരം, ഇന്ന് മഴ പെയ്യും.",
  pa: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਅੱਜ ਮੀਂਹ ਪਵੇਗਾ।",
  as: "নমস্কাৰ, আজি বৰষুণ হ'ব।",
  bho: "प्रणाम, आज बरखा होई।",
};
/** `count` captions of this language, one every two seconds, each a little different. */
export const talk = (language: string, count = 40): Line[] =>
  Array.from({ length: count }, (_, i) => ({
    start_ms: i * 2000 + 137,
    end_ms: i * 2000 + 1893,
    text: `${SENTENCES[language] ?? ""} ${i + 1}`,
  }));

const clock = (ms: number, sign: string): string =>
  new Date(ms).toISOString().slice(11, 23).replace(".", sign);
export const srt = (lines: readonly Line[]): string =>
  lines
    .map((line, i) => {
      const times = `${clock(line.start_ms, ",")} --> ${clock(line.end_ms, ",")}`;
      return `${i + 1}\n${times}\n${line.text}\n`;
    })
    .join("\n");
export const vtt = (lines: readonly Line[]): string =>
  `WEBVTT\n\n${lines
    .map((line) => `${clock(line.start_ms, ".")} --> ${clock(line.end_ms, ".")}\n${line.text}\n`)
    .join("\n")}`;

const site = await workerSite();
export const { door, store, start } = site;
export const api = await boot({ ...door.env, ...(await edgeEnv("cloudfront")) });
export const creator = await newAccount();

export const MASTER = `#EXTM3U
#EXT-X-VERSION:7
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-STREAM-INF:BANDWIDTH=1400000,AVERAGE-BANDWIDTH=900000,RESOLUTION=540x960,FRAME-RATE=25.000,CODECS="avc1.64001f,mp4a.40.2"
540/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=700000,AVERAGE-BANDWIDTH=450000,RESOLUTION=360x640,FRAME-RATE=25.000,CODECS="avc1.64001e,mp4a.40.2"
360/index.m3u8
`;
const PACKAGE: Readonly<Record<string, string>> = {
  "master.m3u8": MASTER,
  "540/index.m3u8": "sizes",
  "540/init.mp4": "start",
  "540/000.m4s": "video",
  "360/index.m3u8": "sizes",
  "360/init.mp4": "start",
  "360/000.m4s": "video",
};
const sha = (text: string): string => createHash("sha256").update(text).digest("hex");
/** A package as the conversion leaves it: its files in the store and their list in the row. */
export async function pack(drama: string, name: string): Promise<void> {
  const file = join(folder, "file");
  for (const [path, text] of Object.entries(PACKAGE)) {
    await writeFile(file, text);
    await store.put(["p", drama, name, path].join("/"), file, "video/mp4");
  }
  const files = Object.entries(PACKAGE).map(([path, text]) => [path, [text.length, sha(text)]]);
  await admin.query("update app.media_assets set files = $2 where package = $1", [
    name,
    JSON.stringify(Object.fromEntries(files)),
  ]);
}
/** A drama of the creator with a page for everybody, whose files lie in the store; the places of its episodes, in order. */
export async function show(more: object = {}, who: SeededAccount = creator): Promise<Place[]> {
  const drama = await newDrama(who.id, more);
  await admin.query(
    `insert into app.handles (handle, channel_id) select 'c' || replace(left(id::text, 23), '-', ''), id
       from app.channels where owner_id = $1 on conflict do nothing`,
    [who.id],
  );
  const places: Place[] = [];
  for (const episode of drama.episodes) {
    await pack(drama.id, episode.package);
    places.push({ drama: String(drama.id), episode: String(episode.id) });
  }
  return places;
}
/** The first episode of a drama of its own. */
export async function scene(more: object = {}, who: SeededAccount = creator): Promise<Place> {
  const [first] = await show({ released: 1, ...more }, who);
  if (!first) throw new Error("no episode");
  return first;
}

interface Sent {
  who?: SeededAccount | null;
  /** The version the caller last read. */
  match?: number;
  body?: string | Buffer | object;
}
const isFile = (body: Sent["body"]): body is string | Buffer =>
  typeof body === "string" || Buffer.isBuffer(body);
function headersOf({ who = creator, match, body }: Sent): Headers {
  const sent = new Headers();
  if (match !== undefined) sent.set("if-match", String(match));
  if (who) sent.set("authorization", `Bearer ${who.token}`);
  if (body !== undefined) sent.set("content-type", isFile(body) ? "text/vtt" : "application/json");
  return sent;
}
/** `line` is the method and what follows the episode's captions, "PUT /hi". A text or bytes go as a file, an object as JSON. */
export async function captions(
  { drama, episode }: Place,
  line: string,
  sent: Sent = {},
): Promise<Answer> {
  const { body } = sent;
  const [method = "", rest = ""] = line.split(" ");
  const reply = await fetch(
    `${api.url}/api/v1/dramas/${drama}/episodes/${episode}/captions${rest}`,
    {
      method,
      headers: headersOf(sent),
      body: isFile(body) ? new Uint8Array(Buffer.from(body)) : JSON.stringify(body),
    },
  );
  return { status: reply.status, body: await read(reply) };
}
/** Every language as it is once a native reader has signed its words (ruling 49); until then its captions wait. */
export async function signed(...languages: string[]): Promise<void> {
  await asWorker(
    "insert into app.open_languages select unnest($1::text[]), 'a test', current_date on conflict do nothing",
    [languages],
  );
}
/** The track once the worker has read its words. */
export async function settled(place: Place, language = "hi", who = creator): Promise<Json> {
  let track: Json;
  const done = async () => {
    track = (await captions(place, `GET /${language}`, { who })).body;
    return track.state !== "unchecked";
  };
  assert.ok(await until(done), "the words are read");
  return track;
}
/** The tracks of an episode, as the drama's list names them. */
export async function tracks({ drama, episode }: Place): Promise<Json[]> {
  const list = await read(await ask(api, `GET /api/v1/dramas/${drama}/captions`, { who: creator }));
  return list.tracks.filter((track: Json) => track.episode_id === episode);
}
/** Status and code of a refusal, or the status and the state of a track. */
export const told = ({ status, body }: Answer): Json[] => [status, body.code ?? body.state];

/** What a guest's phone is told about a free episode. */
interface Play {
  /** The folder of the package in the store, ending in "/". */
  base: string;
  /** The name of the main playlist in there. */
  file: string;
  /** Seconds that a phone and the edge may keep this answer after it changed. */
  kept: number;
}
export async function playOf({ drama, episode }: Place): Promise<Play> {
  const reply = await ask(api, `GET /api/v1/public/dramas/${drama}`);
  const page = await read(reply);
  const { play } = page.episodes.find((one: Json) => one.id === episode);
  const rule = reply.headers.get("cache-control") ?? "";
  const [own, edge, refill] = ["max-age", "s-maxage", "stale-while-revalidate"].map((name) =>
    Number(new RegExp(`${name}=(\\d+)`, "u").exec(rule)?.[1]),
  );
  const kept = Number(own) + Number(edge) + Number(refill);
  return { base: new URL(play.base).pathname.slice(1), file: play.file, kept };
}
/** The same with what lies behind it in the store: the main playlist and, by language, the text of the captions. */
export interface OnAir extends Play {
  playlist: string;
  texts: Record<string, string>;
}
const TRACK = /^#EXT-X-MEDIA:TYPE=SUBTITLES,.*LANGUAGE="(\w+)".*URI="([^"]+)"$/gmu;
export async function onAir(place: Place): Promise<OnAir> {
  const play = await playOf(place);
  const text = async (name: string) =>
    (await store.text(play.base + name)) ?? assert.fail(`no ${name}`);
  const playlist = await text(play.file);
  const texts: Record<string, string> = {};
  for (const [, language = "", uri = ""] of playlist.matchAll(TRACK)) {
    const list = await text(uri);
    const name = list.split("\n").find((row) => row.endsWith(".vtt")) ?? "";
    texts[language] = await text(uri.replace(/[^/]+$/u, name));
  }
  return { ...play, playlist, texts };
}
/** Asks as a phone does until it gets what the test waits for; the seconds it took. */
export async function seconds(place: Place, there: (now: OnAir) => boolean): Promise<number> {
  const from = performance.now();
  assert.ok(await until(async () => there(await onAir(place)), 55_000), "on phones in time");
  return (performance.now() - from) / 1000;
}
