// Several phones of one account, as they ask for passes and send their watch records.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SeededAccount } from "@tribe/fixtures";
import type { Api } from "../../apps/api/dist/test/harness.js";
import { ask, type Json, newAccount, read, rowOf, rowsOf } from "./drama-lab.ts";
import { grant } from "./play-lab.ts";

export interface Phone extends SeededAccount {
  session: string;
  name: string;
  /** Its viewer ticket, once it has sent a record. */
  ticket?: string;
}
/** One more phone of an account that is signed in already. */
export async function phoneOf(who: SeededAccount, name: string): Promise<Phone> {
  const token = randomBytes(32).toString("base64url");
  const { id } = await rowOf(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, device_label, expires_at)
     select account_id, generation, $2, sha256(uuid_send(gen_random_uuid())), $3, expires_at from app.sessions where account_id = $1 limit 1 returning id`,
    [who.id, createHash("sha256").update(token).digest(), name],
  );
  return { id: who.id, token, session: String(id), name };
}
/** A new account that may play these dramas. */
export async function payer(...dramas: Json[]): Promise<SeededAccount> {
  const who = await newAccount();
  for (const drama of dramas) await grant(who, drama.id);
  return who;
}
/** Three phones of such an account. */
export async function three(...dramas: Json[]): Promise<[Phone, Phone, Phone]> {
  const who = await payer(...dramas);
  return [await phoneOf(who, "A"), await phoneOf(who, "B"), await phoneOf(who, "C")];
}

/** Words behind the drama's id: "/pass" and its query. */
export const passOn = (api: Api, phone: Phone, path: string): Promise<Response> =>
  ask(api, `POST /api/v1/dramas/${path}`, { who: phone });

async function ticketOf(api: Api, phone: Phone): Promise<string> {
  const made = await ask(api, "POST /api/v1/viewer/ticket", { who: phone });
  return String((await read(made)).ticket);
}
/** One watch record of a phone with what it says about its place; `place` is what its last pass answered. */
export async function record(
  api: Api,
  phone: Phone,
  [episode, place, state]: [episode: string, place: unknown, state?: string],
): Promise<Json> {
  phone.ticket ??= await ticketOf(api, phone);
  const at = Date.now();
  const beacon = { id: randomUUID(), episode, at, play: at - 30_000, watched: 30_000 };
  const more = { played: 30_000, from: 0, to: 30_000, stall: 0, source: "feed" };
  const body = {
    sent: at,
    beacons: [{ ...beacon, ...more, outcome: "playing" }],
    ...(state !== undefined && { place: { phone: place, state } }),
  };
  const r = await ask(api, "POST /api/v1/viewer/beacons", { ticket: phone.ticket, body });
  return { status: r.status, ...(await read(r)) };
}
let turn: Promise<unknown> = Promise.resolve();
/** Time goes by for one account: every end of its places comes nearer. One statement at a time, for the admin's one connection. */
export function later(who: SeededAccount, seconds: number): Promise<Json> {
  const sql =
    "update app.play_places set until = until - make_interval(secs => $2) where account_id = $1";
  const moved = turn.then(() => rowsOf(sql, [who.id, seconds]));
  turn = moved;
  return moved;
}
