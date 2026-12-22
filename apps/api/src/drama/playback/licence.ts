// VD-320.10. The permit that a phone shows to the licence server of a sealed drama. It is made where the pass is made, so the same
// check stands behind both and both end in the same second. The API never knows a content key.
import { createHmac } from "node:crypto";

const web = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const HEAD = web({ alg: "HS256", typ: "JWT" });
const server = { key: "" };

/** Called once at boot with the key that the licence server knows too. */
export function openLicences(secret: string): void {
  if (secret !== "" && secret.length < 32) throw new Error("Invalid LICENCE_KEY");
  server.key = secret;
}
/** A signed text that names the key of a drama (its id is the drama's) and the Unix second it ends. Null: nothing is sealed. */
export function permit(drama: string, until: number): string | null {
  if (server.key === "") return null;
  const text = `${HEAD}.${web({ keys: [drama.replaceAll("-", "")], exp: until })}`;
  return `${text}.${createHmac("sha256", server.key).update(text).digest("base64url")}`;
}
