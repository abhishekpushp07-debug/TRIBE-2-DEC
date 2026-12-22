// The part of the web client that every call shares, by the same rules as Calls.kt. scripts/contracts/typescript.ts
// writes this file into client.gen.ts as it stands, so it imports nothing.

/** Show your own sentence for the code: the title is English and is meant for a log. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  correlationId: string;
  /** Why a drama is gone, or why a session ended. */
  reason?: string;
  issues?: { path: string; code: string }[];
  [extra: string]: unknown;
}
export type Answer<T> =
  | Value<T>
  /** `repeated`: an earlier try got no answer and may have been done. Read again before you tell the person. */
  | { kind: "problem"; problem: Problem; repeated: boolean }
  /** `mayBeDone`: look before a new wish, or send the same retry key again. */
  | { kind: "no-network"; mayBeDone: boolean };
/** A newer access token; or the person has to sign in again; or nobody could be asked. */
export type Renewal =
  { kind: "token"; token: string } | { kind: "signed-out" } | { kind: "no-network" };
export interface Session {
  /** The access token of now; an empty text for a guest. */
  token: () => Promise<string>;
  /** The server calls `old` too old. */
  renew: (old: string) => Promise<Renewal>;
}
export interface Options {
  session?: Session;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  pause?: (millis: number) => Promise<void>;
  chance?: () => number;
}
export interface Init {
  signal?: AbortSignal;
}
type Asked = string | number | boolean | undefined;
interface Ask {
  method: string;
  path: string;
  /** Whether the contract names the session: a public answer never learns who asks. */
  session: boolean;
  query: Record<string, Asked>;
  headers: Record<string, string | undefined>;
  body: unknown;
  read: "json" | "blob" | "nothing";
}
export interface Client {
  base: string;
  session: Session;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  pause: (millis: number) => Promise<void>;
  chance: () => number;
}
interface Call {
  client: Client;
  ask: Ask;
  signal: AbortSignal;
}
interface State {
  token: string;
  renewals: number;
  repeats: number;
  mayBeDone: boolean;
}
/** One try; its status is 0 when no whole answer came. */
interface Tried {
  status: number;
  retryAfter: number;
  problem?: Problem;
  value?: unknown;
}

type Step = "again" | "stop" | "no-network";
interface Value<T> {
  kind: "value";
  value: T;
}

const REPEATS = 3;
const FIRST_MS = 1000;
const SPREAD = 0.5;
const LONGEST_ASKED_S = 30;
const GUEST: Session = {
  token: () => Promise.resolve(""),
  renew: () => Promise.resolve({ kind: "signed-out" }),
};
const NEVER = new AbortController().signal;

export const clientOf = (base: string, options: Options): Client => ({
  base,
  session: GUEST,
  fetch: (url, init) => fetch(url, init),
  pause: (millis) => new Promise((done) => setTimeout(done, millis)),
  chance: Math.random,
  ...options,
});

export async function call<T>(
  client: Client,
  asked: Partial<Ask> & Pick<Ask, "method" | "path" | "session">,
  init: Init = {},
): Promise<Answer<T>> {
  const ask: Ask = { query: {}, headers: {}, body: undefined, read: "json", ...asked };
  const one = { client, ask, signal: init.signal ?? NEVER };
  const token = ask.session ? await client.session.token() : "";
  const state: State = { token, renewals: 0, repeats: 0, mayBeDone: false };
  let tried = await attempt(one, token);
  let next = await nextStep(one, tried, state);
  while (next === "again") {
    tried = await attempt(one, state.token);
    next = await nextStep(one, tried, state);
  }
  return answerOf<T>(ask, next === "no-network" ? LOST : tried, state.mayBeDone);
}

const LOST: Tried = { status: 0, retryAfter: 0 };

/** Renews the token or waits, as the try asks for; the state then holds what the next try needs. */
async function nextStep(one: Call, tried: Tried, state: State): Promise<Step> {
  if (state.renewals === 0 && asksToRenew(tried, state.token)) return renew(one, state);
  const wait = waitOf(one, tried, state.repeats);
  if (wait === undefined || isOver(one)) return "stop";
  await one.client.pause(wait);
  if (isOver(one)) return "stop";
  state.mayBeDone ||= lostWrite(one.ask, tried);
  state.repeats++;
  return "again";
}

const isOver = ({ signal }: Call) => signal.aborted;

async function renew({ client }: Call, state: State): Promise<Step> {
  state.renewals++;
  const newer = await client.session.renew(state.token);
  if (newer.kind === "signed-out") return "stop";
  if (newer.kind === "no-network") return newer.kind;
  state.token = newer.token;
  return "again";
}

/** A value inside an address, in the path or in the query. */
export const part = (value: string | number | boolean): string => encodeURIComponent(value);

const asksToRenew = ({ problem }: Tried, token: string) =>
  token !== "" && problem?.code === "SESSION_EXPIRED" && problem.reason === undefined;

/** Nobody knows whether the server did it: no answer came, or something in front of the server gave up. */
const isLost = ({ status }: Tried) => status === 0 || [502, 503, 504].includes(status);

const lostWrite = (ask: Ask, tried: Tried) => isLost(tried) && ask.method !== "GET";

/** Doing it twice is the same as doing it once: by its method, its retry key, or the revision it changes. */
function isRepeatable({ method, headers }: Ask): boolean {
  const keyed = [headers["Idempotency-Key"], headers["If-Match"]].some((key) => key !== undefined);
  return keyed || ["GET", "PUT", "DELETE"].includes(method);
}

/** 1, 2, then 4 seconds, each up to half longer by chance; Retry-After counts when it is longer. */
function waitOf({ client, ask }: Call, tried: Tried, repeats: number): number | undefined {
  const again = isLost(tried) ? isRepeatable(ask) : tried.status === 429;
  const soon = repeats < REPEATS && tried.retryAfter <= LONGEST_ASKED_S;
  if (!again || !soon) return undefined;
  const wait = Math.max(FIRST_MS * 2 ** repeats, tried.retryAfter * 1000);
  return wait + Math.floor(wait * SPREAD * client.chance());
}

function answerOf<T>(ask: Ask, tried: Tried, before: boolean): Answer<T> {
  const { problem, value, status } = tried;
  if (status === 0) return { kind: "no-network", mayBeDone: before || lostWrite(ask, tried) };
  if (problem !== undefined) return { kind: "problem", problem, repeated: before };
  const answer: Value<unknown> = { kind: "value", value };
  if (isPromised<T>(answer)) return answer;
  return { kind: "problem", problem: unknown(status), repeated: before };
}

/** The contract promises the type of a value; a page is as new as its server and does not check it again. */
const isPromised = <T>(answer: Value<unknown>): answer is Value<T> => answer.value !== null;

async function attempt({ client, ask, signal }: Call, token: string): Promise<Tried> {
  const { method, path, query, body } = ask;
  const asked = Object.entries(query).flatMap(([name, value]) =>
    value === undefined ? [] : [`${name}=${part(value)}`],
  );
  const url = client.base + path + (asked.length === 0 ? "" : `?${asked.join("&")}`);
  const request: RequestInit = { method, headers: headersOf(ask, token), signal };
  if (body !== undefined) request.body = body instanceof Blob ? body : JSON.stringify(body);
  try {
    return await readTry(await client.fetch(url, request), ask);
  } catch {
    return LOST;
  }
}

/** A file goes as its own bytes, whatever a page thinks its kind is. */
const FILE = "application/octet-stream";

function headersOf(ask: Ask, token: string): Headers {
  const headers = new Headers({ Accept: ask.read === "blob" ? "*/*" : "application/json" });
  if (token !== "") headers.set("Authorization", `Bearer ${token}`);
  if (ask.body !== undefined)
    headers.set("Content-Type", ask.body instanceof Blob ? FILE : "application/json");
  for (const [name, value] of Object.entries(ask.headers))
    if (value !== undefined) headers.set(name, value);
  return headers;
}

async function readTry(response: Response, { read }: Ask): Promise<Tried> {
  const { status, ok } = response;
  const seconds = Number(response.headers.get("Retry-After"));
  const tried = { status, retryAfter: seconds > 0 ? seconds : 0 };
  if (ok && read === "blob") return { ...tried, value: await response.blob() };
  const body = await response.text();
  if (ok && read === "nothing") return tried;
  try {
    const said: unknown = JSON.parse(body);
    return { ...tried, ...(ok ? { value: said } : { problem: problemOf(said, status) }) };
  } catch {
    return { ...tried, problem: unknown(status) };
  }
}

function problemOf(said: unknown, status: number): Problem {
  return isProblem(said) ? said : unknown(status);
}

const isProblem = (said: unknown): said is Problem =>
  typeof said === "object" && said !== null && "code" in said;

/** Something in front of our server said it, or a server that is newer than this page. */
const unknown = (status: number): Problem => ({
  type: "about:blank",
  title: "",
  status,
  code: "UNKNOWN",
  correlationId: "",
});
