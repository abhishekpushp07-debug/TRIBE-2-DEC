// VD-304. What the edge asks itself before it gives any byte of a drama, on every request, warm or cold. The supplier checks the
// signature; this checks what was signed: the shape of the path, which pass it is, and the block list. A request has to get by
// both, and nobody promises which of them runs first, so nothing here is taken as checked already.
// CloudFront runs this file as a "viewer request" function (runtime 2.0) and the edge double runs the same bytes: see
// scripts/drama/edge-rules.ts, which packs it. The supplier's language has no for-of, destructuring, spread, "?.", default
// value or async arrow, and no function over 10,240 bytes.
export interface Word {
  value: string;
  /** Only there when the name comes more than once. */
  multiValue?: { value: string }[];
}
export type Words = Record<string, Word | undefined>;
export interface Asked {
  method: string;
  uri: string;
  querystring: Words;
  cookies: Words;
}
interface Answer {
  statusCode: number;
  headers: Record<string, { value: string }>;
}
// The supplier's own module; the packing writes its import.
declare const cf: { kvs: () => { exists: (name: string) => Promise<boolean> } };

// p/<drama>/<package>/<file>, as the worker writes it: small letters and digits, at most two folders deep. A dot, a slash or a
// name in any other place is no file of ours, so no decoding and no store can make another file of it.
const FILE =
  /^\/p\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/([0-9a-f]{32})\/(?:[a-z0-9-]{1,32}\/){0,2}[a-z0-9-]{1,64}\.[a-z0-9]{2,5}$/;
// The episodes of a UA16 drama from one number on, which the API writes for the holders of an age pass (VD-302.09).
const PAGE = /^\/api\/v1\/grown\/dramas\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/\d{1,3}$/;
// What our signer signs at CloudFront: one folder, with the number of the pass at the end or, in a free address, without one.
const POLICY = /"Resource":"[^"?]*(?:\?v=([0-9a-f]{16}))?"/;
const BASE64 = /^(?:[a-z0-9~-]{4})+(?:[a-z0-9~-]{2}__|[a-z0-9~-]{3}_)?$/i;
// Bunny signs inside the path, in front of the file.
const TOKEN =
  /^\/bcdn_token=HS256-[\w-]+&token_path=[\w%-]+(?:&v=([0-9a-f]{16}))?&expires=\d+(\/.*)$/;
/** The worker asks here whether the block list can be read (VD-304.05). */
const STATE = "/edge/state";

function answer(statusCode: number): Answer {
  return { statusCode, headers: { "cache-control": { value: "no-store" } } };
}

/** The signed text in the address; empty when it is not there exactly once. */
function policyOf(words: Words): string {
  const word = words.Policy;
  if (word === undefined || word.multiValue !== undefined || !BASE64.test(word.value)) return "";
  return atob(word.value.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/"));
}

/** A second signed text somewhere, or a number that nobody signed: the supplier may have checked another one than is read here. */
function odd(asked: Asked, number: string | undefined): boolean {
  const second = number === undefined ? /%|^policy$|^v$/i : /%|^policy$/i;
  const words = Object.keys(asked.querystring);
  if (words.some((name) => name !== "Policy" && second.test(name))) return true;
  return Object.keys(asked.cookies).some((name) => /^cloudfront-/i.test(name));
}

/** The three names under which a request can be on the block list: its drama, its package, and its pass or free address. */
type Names = [drama: string, pack: string, own: string];
/** The names of what stands at a path for the holder of this pass, or for everybody without one; null when it is none of ours. */
function at(path: string, number: string | undefined): Names | null {
  const file = FILE.exec(path);
  const pass = number === undefined ? "" : `pass:${number}`;
  // A page is never open to everybody, and says itself when its drama has left: only the pass can be on the list.
  if (file === null) return pass !== "" && PAGE.test(path) ? [pass, pass, pass] : null;
  const pack = String(file[2]);
  return [`drama:${String(file[1])}`, `package:${pack}`, pass === "" ? `free:${pack}` : pass];
}
/** What the address opens by what was signed. */
function namesOf(asked: Asked): Names | null {
  const token = TOKEN.exec(asked.uri);
  const signed = token ?? POLICY.exec(policyOf(asked.querystring));
  if (signed === null || odd(asked, signed[1])) return null;
  return at(token === null ? asked.uri : String(token[2]), signed[1]);
}

/** What the block list says. When it cannot be read, the signature alone decides, and staff are told. */
async function listed(names: Names): Promise<"on" | "off" | "unread"> {
  try {
    const list = cf.kvs();
    const all = (await list.exists(names[0])) || (await list.exists(names[1]));
    return all || (await list.exists(names[2])) ? "on" : "off";
  } catch (error) {
    console.log(`edge_list_unread ${String(error)}`);
    return "unread";
  }
}

async function check(asked: Asked): Promise<Asked | Answer> {
  if (asked.method !== "GET" && asked.method !== "HEAD") return answer(403);
  if (asked.uri === STATE) {
    return answer((await listed([STATE, STATE, STATE])) === "unread" ? 503 : 200);
  }
  const names = namesOf(asked);
  return names === null || (await listed(names)) === "on" ? answer(403) : asked;
}

/** What it gives back is the request, which goes on, or an answer, which ends it. A fault of this file closes the edge. */
export async function handler(event: { request: Asked }): Promise<Asked | Answer> {
  try {
    return await check(event.request);
  } catch (error) {
    console.log(`edge_check_fault ${String(error)}`);
    return answer(403);
  }
}
