// A member of staff with a name, a password and an authenticator app, made as an admin's invitation makes one.
import { codeAt } from "../../apps/api/dist/src/drama/safety/totp.js";
import type { Served } from "./safety-api.ts";
import type { Person, Staff } from "./safety-kit.ts";

export { codeAt } from "../../apps/api/dist/src/drama/safety/totp.js";
export const PASSWORD = "correct horse battery";
/** The number of the thirty seconds of now. */
export const now = (): number => Math.floor(Date.now() / 30_000);

/** What an authenticator app reads from the QR code. */
function secretOf(address: string): Buffer {
  const letters = new URL(address).searchParams.get("secret") ?? "";
  const bits = Array.from(letters, (l) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(l).toString(2).padStart(5, "0"),
  ).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)));
}
export interface Member {
  boss: Staff;
  who: Person;
  name: string;
  invite: { invite: unknown; password: string };
  secret: Buffer;
  code: () => string;
}
export async function member({ db, call }: Pick<Served, "db" | "call">): Promise<Member> {
  const [boss, who] = [await db.staff("admin"), await db.person()];
  const name = `m${who.id.replaceAll("-", "").slice(20)}`;
  const invite = await call("POST /staff/members", { accountId: who.id, name }, boss);
  if (invite.status !== 201) throw new Error(`the invitation was refused: ${invite.status}`);
  const body = { invite: invite.body.invite, password: PASSWORD };
  const made = await call("POST /me/staff", body, who);
  if (made.status !== 201) throw new Error(`the invitation did not work: ${made.status}`);
  const secret = secretOf(String(made.body.otpauth));
  return { boss, who, name, invite: body, secret, code: () => codeAt(secret, now()) };
}
