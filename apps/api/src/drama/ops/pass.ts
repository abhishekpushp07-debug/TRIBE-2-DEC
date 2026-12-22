// VD-913.09: the pass with which the live page reads the watcher outside while this API is away. It says until when it is good and
// nothing about who holds it; it lives as long as a staff session can.
import { createHmac } from "node:crypto";
import { nowSecond } from "../playback/play";

const LIFE_S = 12 * 3600;
const held = { key: "" };
/** Called once at boot. Empty: there is no watcher. */
export function openPasses(key: string): void {
  if (key !== "" && key.length < 32) throw new Error("Invalid WATCHER_KEY");
  held.key = key;
}
export function newPass(): string | null {
  if (held.key === "") return null;
  const until = String(nowSecond() + LIFE_S);
  return `${until}.${createHmac("sha256", held.key).update(`pass.${until}`).digest("base64url")}`;
}
