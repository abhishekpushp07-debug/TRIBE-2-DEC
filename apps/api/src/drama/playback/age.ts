// VD-302.09, VD-302.17: the free episodes of UA16 dramas for a device that took the one age step. The step's answer brings an age
// pass: a signed address of a folder at the edge. In it lie the episode pages of every drama with the addresses the shared
// answers leave out (GrownController), the same bytes for each such device. So the edge checks the pass and answers from its
// memory, for as long as the pass lives, and our server hears of the step only.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import type { Signed } from "./edge";
import { iso, nowSecond, signer } from "./play";

const FOLDER = "api/v1/grown/";
/** Two lives of a viewer ticket, which brings a new age pass every day: a phone that finds us away still has one for a day. */
const LIFE = 2 * 86_400;

const digest = (text: string) => createHash("sha256").update(text).digest();
const door: { key: Buffer | null } = { key: null };
/** Called once at boot. Empty: the edge has no key to these pages, so nobody gets an age pass. A bad setting throws by its name. */
export function openAge(setting: string): void {
  if (setting !== "" && setting.length < 32) throw new Error("Invalid EDGE_ORIGIN_KEY");
  door.key = setting === "" ? null : digest(setting);
}

/** Its number names it in the block list, like that of any pass. */
export function agePass(): (Signed & { expires_at: string }) | null {
  const sign = door.key && signer();
  if (!sign) return null;
  const until = nowSecond() + LIFE;
  return { ...sign(FOLDER, until, randomBytes(8).toString("hex")), expires_at: iso(until) };
}

/** The edge sends its key only from the folder it guards. We match a path in any letters and the edge does not, so ask for its own. */
export function fromEdge(req: Request): boolean {
  const given = digest(String(req.headers["x-edge-key"] ?? ""));
  return door.key !== null && req.path.startsWith(`/${FOLDER}`) && timingSafeEqual(given, door.key);
}
