// What a phone needs to play one package. The edge checks `query` on every file under `base`, so the address of a locked
// episode is only ever made after the access check (plan 07, VD-301 to VD-304).
import { createCipheriv, createHmac, randomInt } from "node:crypto";
import { systemClock } from "@tribe/policy";
import { type EdgeConfig, edgeOrigin, openEdge, type Signed, type Signer } from "./edge";

const PLAYLIST = "master.m3u8";
export interface Play extends Signed {
  /** The playlist inside `base`; today always the same name, but an app must take whatever stands here. */
  file: string;
  expires_at: string;
  /** The same package at a second supplier, for an app to try when `base` does not answer. Null: there is none. */
  spare: Signed | null;
}

const iso = (second: number) => new Date(second * 1000).toISOString();
export const nowSecond = (): number => Math.floor(systemClock.now().getTime() / 1000);

const WINDOW = 86_400;
const KEEP = 20_000;

/** One signature per package and window: a signature costs about half a millisecond, a repeat almost nothing. */
function cached(sign: Signer): Signer {
  const known = new Map<string, Signed>();
  return (folder, until) => {
    const name = `${folder}|${until}`;
    const hit = known.get(name);
    if (hit) return hit;
    const signed = sign(folder, until);
    known.set(name, signed);
    if (known.size > KEEP) known.delete(known.keys().next().value ?? "");
    return signed;
  };
}

const edge: { sign: Signer | null; free: Signer | null; origin: string; secret: string } = {
  sign: null,
  free: null,
  origin: "",
  secret: "",
};
/** Called once at boot. A bad key or setting throws and the API does not start. */
export function openPlay(cfg: EdgeConfig): void {
  edge.sign = openEdge(cfg);
  edge.free = edge.sign && cached(edge.sign);
  edge.origin = edge.sign ? edgeOrigin(cfg.EDGE_BASE_URL) : "";
  edge.secret = cfg.EDGE_SIGNING_KEY;
}
export const signer = (): Signer | null => edge.sign;

/**
 * Opens the folder names in the shared cards of one drama. Only a pass for the whole drama carries it, so its holder plays an
 * episode that came out after the pass without a new one (VD-303.04). It opens no file: for that the edge asks for the pass.
 */
const folderKey = (drama: string): Buffer =>
  createHmac("sha256", edge.secret).update(`folders of ${drama}`).digest().subarray(0, 16);
/** The folder of a locked episode for a shared card: one AES block over a random name, so the same text from every process. */
export function sealFolder(drama: string, pack: string | null): string | null {
  if (!edge.sign || pack === null) return null;
  const aes = createCipheriv("aes-128-cbc", folderKey(drama), Buffer.alloc(16)).setAutoPadding(
    false,
  );
  return aes.update(pack, "hex", "base64url") + aes.final("base64url");
}

/**
 * The shared answer for a free episode: the same text for everyone and from every process within one window of 24 hours, valid
 * for 48 to 72 hours, so a page that is a day old at the edge and a day old on the phone still plays. Null: no edge, or a UA16 drama, whose address is only given by the pass route after the age step.
 */
const freeUntil = (): number => (Math.floor(nowSecond() / WINDOW) + 3) * WINDOW;
export function freePlay(drama: string, pack: string, rating: string | null): Play | null {
  if (!edge.free || rating === "UA16") return null;
  const until = freeUntil();
  const signed = edge.free(`p/${drama}/${pack}/`, until);
  return { ...signed, file: PLAYLIST, expires_at: iso(until), spare: null };
}

/**
 * The pictures of a drama's cover: they lie in a folder of their own that the edge opens to everybody (VD-215). The manifest
 * names the widths, and each picture is "<width>.jpg". Null for a UA16 drama: its card in a shared list has no picture. A caller
 * whose reader has already chosen the drama gives no rating.
 */
export function coverPlay(drama: string, pack: string, rating: string | null): Play | null {
  if (!edge.free || rating === "UA16") return null;
  const base = `${edge.origin}/c/${drama}/${pack}/`;
  return { base, query: "", file: "720.jpg", expires_at: iso(freeUntil()), spare: null };
}

/** Passes for single episodes in one answer; `next` names where the rest starts. */
const PASSES = 20;

/** After access has ended a pass goes on this long, so that the open episode can finish. */
export const FINISH = 600;
/** A pass renewed without the database ends at the latest this long after the last time the database said yes. */
export const HARD = 90 * 60;

/** An episode the caller may play. `whole` and `single` are the Unix seconds until which the drama or this episode is open. */
export interface Open {
  id: string;
  number: number;
  package: string;
  whole: number | null;
  single: number | null;
}
interface Mark {
  drama: string;
  number: string;
  /** Seconds a pass lives, unless its grant ends sooner. */
  life: number;
  /** Seconds it goes on after its grant. */
  finish: number;
}
interface Order extends Mark {
  from: number;
}
export type Pass = Signed & { expires_at: string; access_until: string | null };
export interface Passes {
  file: string;
  passes: Pass[];
  /** `pass` is the index of its pass, `path` its folder under that pass's base. */
  episodes: { id: string; number: number; pass: number; path: string }[];
  /** Opens the member `sealed` of the drama's shared cards. Null: the passes are for single episodes. */
  folder_key: string | null;
  /** Ask again after this moment; spread out, so that viewers who start together do not come back together. Null: do not. */
  renew_after: string | null;
  next: number | null;
}
/** What a phone hands back to renew while the database is away: the folders of its passes and when access to each ends. */
export interface Running {
  drama: string;
  number: string;
  hard: number;
  open: Folder[];
}
/** A folder under the drama's, and the Unix second when access to it ends. */
type Folder = readonly [path: string, access: number | null];
/** Only for a value that came out of our own seal. */
export const isRunning = (value: unknown): value is Running =>
  value instanceof Object && "hard" in value && "open" in value;

const finite = (until: number) => (Number.isFinite(until) ? Math.floor(until) : null);
function makePass(sign: Signer, mark: Mark, [path, access]: Folder): Pass {
  const end = nowSecond() + mark.life;
  const until = access === null ? end : Math.min(end, access + mark.finish);
  return {
    ...sign(`p/${mark.drama}/${path}`, until, mark.number),
    expires_at: iso(until),
    access_until: access === null ? null : iso(access),
  };
}
/** Between 40% and 60% of the life. A grant that ends before its pass gives nothing new, so then nobody asks again. */
function renewAfter(life: number, ends: readonly (number | null)[]): string | null {
  const now = nowSecond();
  if (ends.every((end) => end !== null && end <= now + life)) return null;
  return iso(now + randomInt(Math.floor(life * 0.4), Math.floor(life * 0.6)));
}

/** One pass for the whole drama, or one for each single episode; and what the phone needs to renew them. */
export function makePasses(
  sign: Signer,
  open: readonly Open[],
  order: Order,
): { answer: Passes; running: Running } {
  const list = open.filter((e) => e.number >= order.from);
  const whole = open[0]?.whole ?? null;
  const part = whole === null ? list.slice(0, PASSES) : list;
  const folders: Folder[] =
    whole === null
      ? part.map((e) => [`${e.package}/`, finite(e.single ?? 0)])
      : [["", finite(whole)]];
  const answer = {
    file: PLAYLIST,
    passes: folders.map((folder) => makePass(sign, order, folder)),
    episodes: part.map((e, i) =>
      whole === null
        ? { id: e.id, number: e.number, pass: i, path: "" }
        : { id: e.id, number: e.number, pass: 0, path: `${e.package}/` },
    ),
    folder_key: whole === null ? null : folderKey(order.drama).toString("base64url"),
    renew_after: renewAfter(
      order.life,
      folders.map(([, end]) => end),
    ),
    next: list[part.length]?.number ?? null,
  };
  const { drama, number } = order;
  return { answer, running: { drama, number, hard: nowSecond() + HARD, open: folders } };
}

/** The same passes again, with the same number, so that a block still holds. Null: too long without the database. */
export function renewPasses(sign: Signer, { drama, number, hard, open }: Running): Pass[] | null {
  const life = hard - nowSecond();
  if (life < 60) return null;
  const mark = { drama, number, life, finish: FINISH };
  return open.map((folder) => makePass(sign, mark, folder));
}
