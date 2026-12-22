// What a phone needs to play one package. The edge checks `query` on every file under `base`, so the address of a locked
// episode is only ever made after the access check (plan 07, VD-301 to VD-304).
import { createHash, randomInt } from "node:crypto";
import { systemClock } from "@tribe/policy";
import { type EdgeConfig, openEdge, type Signed, type Signer } from "./edge";

const PLAYLIST = "master.m3u8";
export interface Play extends Signed {
  /** The playlist inside `base`. */
  file: typeof PLAYLIST;
  expires_at: string;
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

const edge: { sign: Signer | null; free: Signer | null } = { sign: null, free: null };
/** Called once at boot. A bad key or setting throws and the API does not start. */
export function openPlay(cfg: EdgeConfig): void {
  edge.sign = openEdge(cfg);
  edge.free = edge.sign && cached(edge.sign);
}
export const signer = (): Signer | null => edge.sign;

/**
 * The shared answer for a free episode: the same text for everyone and from every process within one window of 24 hours, valid
 * for at least 24 hours more. Null: no edge, or a UA16 drama, whose address is only given by the pass route after the age step.
 */
export function freePlay(drama: string, pack: string, rating: string | null): Play | null {
  if (!edge.free || rating === "UA16") return null;
  const until = (Math.floor(nowSecond() / WINDOW) + 2) * WINDOW;
  const signed = edge.free(`p/${drama}/${pack}/`, until);
  return { ...signed, file: PLAYLIST, expires_at: iso(until) };
}

/** Passes for single episodes in one answer; `next` names where the rest starts. */
const PASSES = 20;

/** The id a pass carries and the block list names: the same in the database (app.pass_id), and it tells nobody the account. */
const passId = (viewer: string) =>
  createHash("sha256").update(`${viewer}:pass`).digest("hex").slice(0, 16);

/** An episode the caller may play. `whole` and `single` are the Unix seconds until which the drama or this episode is open. */
export interface Open {
  id: string;
  number: number;
  package: string;
  whole: number | null;
  single: number | null;
}
interface Order {
  drama: string;
  viewer: string;
  /** Seconds a pass lives, unless its grant ends sooner. */
  life: number;
  from: number;
}
export interface Passes {
  file: typeof PLAYLIST;
  passes: (Signed & { expires_at: string })[];
  /** `pass` is the index of its pass, `path` its folder under that pass's base. */
  episodes: { id: string; number: number; pass: number; path: string }[];
  /** Ask again after this moment; spread out, so that viewers who start together do not come back together. */
  renew_after: string;
  next: number | null;
}

/** One pass for the whole drama, or one for each single episode. */
export function makePasses(sign: Signer, open: readonly Open[], order: Order): Passes {
  const now = nowSecond();
  const folder = `p/${order.drama}/`;
  const make = (path: string, end: number) => {
    const until = Math.min(now + order.life, Math.floor(end));
    return { ...sign(path, until, passId(order.viewer)), expires_at: iso(until) };
  };
  const list = open.filter((e) => e.number >= order.from);
  const whole = open[0]?.whole ?? null;
  const part = whole === null ? list.slice(0, PASSES) : list;
  const renew = now + randomInt(Math.floor(order.life * 0.4), Math.floor(order.life * 0.75));
  const rest = {
    file: PLAYLIST,
    renew_after: iso(renew),
    next: list[part.length]?.number ?? null,
  } as const;
  if (whole !== null) {
    const episodes = part.map(({ id, number, package: pack }) => ({
      id,
      number,
      pass: 0,
      path: `${pack}/`,
    }));
    return { ...rest, passes: [make(folder, whole)], episodes };
  }
  const passes = part.map((e) => make(`${folder}${e.package}/`, e.single ?? now));
  return {
    ...rest,
    passes,
    episodes: part.map(({ id, number }, pass) => ({ id, number, pass, path: "" })),
  };
}
