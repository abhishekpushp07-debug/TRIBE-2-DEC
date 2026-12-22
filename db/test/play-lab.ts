// One API process and one edge for each supplier, two dramas with files, and the people who ask for passes.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import type { SeededAccount } from "@tribe/fixtures";
import type { Api } from "../../apps/api/dist/test/harness.js";
import { ask, boot, built, type Json, newAccount, newDrama, read, rowOf } from "./drama-lab.ts";
import { edgeEnv, openDouble, putFiles, type Signed, type Supplier, KINDS } from "./edge-lab.ts";

export const [creator, viewer, stranger] = [
  await newAccount(),
  await newAccount(),
  await newAccount(),
];
export const dramaA: Json = await newDrama(creator.id, { released: 8, drafts: 1 });
export const dramaB: Json = await newDrama(creator.id, { released: 6 });
for (const drama of [dramaA, dramaB]) await putFiles(drama, KINDS);

async function openSite(supplier: Supplier) {
  const env = await edgeEnv(supplier);
  return { env, edge: await openDouble(env), api: await boot(env) };
}
type Site = Awaited<ReturnType<typeof openSite>>;
export const sites = { cloudfront: await openSite("cloudfront"), bunny: await openSite("bunny") };

/** `path` goes on after the drama's address: its id, "/pass" and what follows. */
export const passAt = (api: Api, path: string, who?: SeededAccount | null): Promise<Response> =>
  ask(api, `POST /api/v1/dramas/${path}`, who ? { who } : {});
export const pass = (api: Api, drama: string, who?: SeededAccount | null): Promise<Response> =>
  passAt(api, `${drama}/pass`, who);
/** One episode, or none for the whole drama, and the end of the grant. */
type Terms = [episode?: string | null, until?: Date | null];
export const grant = async (
  who: SeededAccount,
  drama: string,
  ...[episode, until]: Terms
): Promise<string> => {
  const { id } = await rowOf(
    `insert into app.grants (account_id, drama_id, episode_id, source, source_key, valid_until)
     values ($1, $2, $3, 'promo', gen_random_uuid()::text, $4) returning id`,
    [who.id, drama, episode, until],
  );
  return String(id);
};
const TOKENS = "a-key-of-the-tests-for-access-tokens-00";
/** What an API process needs to know the signed access tokens of these tests. */
export const tokenEnv = { ACCESS_TOKEN_KEYS: TOKENS };
/** The same person with a signed access token, good for ten minutes in memory, in place of the session's own secret. */
export async function signed(who: SeededAccount): Promise<SeededAccount> {
  const { issueAccess } = await built("apps/api/dist/src/access/api.js");
  const s = await rowOf(
    "select id, generation, expires_at from app.sessions where account_id = $1",
    [who.id],
  );
  const claims = { accountId: who.id, sessionId: s.id, generation: Number(s.generation) };
  const times = { now: new Date(), sessionEnds: s.expires_at };
  const { accessToken } = issueAccess([TOKENS], { ...claims, shared: false }, times);
  return { ...who, token: String(accessToken) };
}
/** A viewer with one fresh whole-drama grant and the pass it gives. */
export async function granted(
  site: Pick<Site, "api">,
  drama: string,
  until: Date | null = null,
): Promise<{ who: SeededAccount; id: string; body: Json }> {
  const who = await newAccount();
  const id = await grant(who, drama, null, until);
  const r = await pass(site.api, drama, who);
  assert.equal(r.status, 200);
  return { who, id, body: await read(r) };
}
export const minutes = (time: string): number => (new Date(time).getTime() - Date.now()) / 60_000;
/** The number of a pass, wherever its supplier carries it. */
export const number = (signed: Signed): string | undefined =>
  /[?&]v=([0-9a-f]{16})/u.exec(`?${signed.query}&${new URL(signed.base).pathname}`)?.[1];
/** The code of a refusal. */
export const code = async (r: Response): Promise<string> => String((await read(r)).code);
export const PLAY = fileURLToPath(
  new URL("../../apps/api/dist/src/drama/playback/play.js", import.meta.url),
);
