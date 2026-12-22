// VD-322.02: the part of the edge function that opens an address with its token in the path. Safari's own player and a TV ask for
// the files of a playlist by their relative names, and only what stands before the name survives that. The API signs such an
// address in apps/api/src/drama/playback/edge.ts. No import and no state, so the supplier's small runtime can run it as it is.

/** What a good token opens: the file as the store names it, and the number of the pass, by which the block list knows it. */
export interface Opened {
  path: string;
  number: string | null;
}

/** /t/<end>.<names in the folder>.<number or 0>.<token>/p/<drama>/<package>/<file> */
const FORM =
  /^\/t\/(\d{10}\.[23]\.(?:0|[0-9a-f]{16}))\.([\w-]{43})\/(p(?:\/[\w-]+){1,3}\/[\w-]+\.[a-z0-9]{3,4})$/;
/** Null: the shared address of a free episode, which has none. */
const numberIn = (text: string): string | null => /[0-9a-f]{16}$/.exec(text)?.[0] ?? null;

/** Looks at every letter, so the time it takes says nothing about where two texts begin to differ. */
function same(a: string, b: string): boolean {
  let different = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}

/**
 * `uri` is the path as it was sent, `now` in Unix seconds, and `sign` the HMAC-SHA256 of a text in base64url under the key that
 * comes out of the signing key. The caller goes on with `path` alone: the token never reaches the cache.
 */
export function openPath(uri: string, now: number, sign: (text: string) => string): Opened | null {
  const [, text = "", token = "", path = ""] = FORM.exec(uri) ?? [];
  const [end, names] = text.split(".").map(Number);
  const folder = path.split("/").slice(0, names).join("/");
  const good = same(token, sign(`${text}/${folder}/`)) && Number(end) > now;
  return good ? { path: `/${path}`, number: numberIn(text) } : null;
}
