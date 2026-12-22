// VD-913.09: what a watcher at another supplier holds for the live page: the last picture our worker gave it, and its own try to play
// a video. The page asks here too, so it still opens when our API or our database is away. Everything is in memory only.
//   PORT=8080 WATCHER_KEY=<as at our API and worker> STAFF_ORIGIN=https://<the page's origin>
//   WATCH_PAGE=https://<our API>/api/v1/public/dramas/<id>/episodes node scripts/drama/outside-page.ts
import { createHmac, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import type { ReadLiveAnswer } from "../../packages/contracts/src/client.gen.ts";
import { keepTrying, type Played } from "./outside-play.ts";

/** What the page is told. The picture goes to a good pass only; whether a video plays anybody can try for himself. */
export interface Outside {
  now: string;
  played: Played | null;
  picture: ReadLiveAnswer | null;
}
interface Settings {
  key: string;
  origin: string;
  page: string;
  everyMs?: number;
}
const HEADERS = {
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
  "cache-control": "no-store",
};
const PICTURE_BYTES = 512 * 1024;
const PASS_BYTES = 1024;

/** Null when it is longer than it may be, or does not say how long it is. */
async function bodyOf(req: IncomingMessage, most: number): Promise<string | null> {
  const long = Number(req.headers["content-length"] ?? Infinity);
  return long <= most ? text(req) : null;
}
/** Our own worker signed it, so its form is that of the contract. */
const isPicture = (said: unknown): said is ReadLiveAnswer =>
  said instanceof Object && "now" in said && "figures" in said;
function passIn(said: unknown): string {
  if (!(said instanceof Object) || !("pass" in said)) return "";
  return typeof said.pass === "string" ? said.pass : "";
}

/** Whether `by` is our signature of `words`. The worker signs the picture, the API signs the pass. */
function isOurs(key: string, words: string, by: Buffer): boolean {
  const good = createHmac("sha256", key).update(words).digest();
  return good.length === by.length && timingSafeEqual(good, by);
}
function isGood(key: string, pass: string): boolean {
  const [until = "", by = ""] = pass.split(".");
  if (!isOurs(key, `pass.${until}`, Buffer.from(by, "base64url"))) return false;
  return Number(until) > Date.now() / 1000;
}

type Held = Omit<Outside, "now">;
/** Keeps a picture that our worker signed, unless a newer one is here. Answers with the status. */
async function take(req: IncomingMessage, key: string, held: Held): Promise<number> {
  const body = await bodyOf(req, PICTURE_BYTES);
  if (body === null) return 413;
  if (!isOurs(key, body, Buffer.from(String(req.headers["x-signature"]), "hex"))) return 403;
  const picture: unknown = JSON.parse(body);
  if (!isPicture(picture)) return 400;
  const last = Date.parse(held.picture?.now ?? "1970-01-01");
  if (last < Date.parse(picture.now)) held.picture = picture;
  return 204;
}
async function tell(req: IncomingMessage, key: string, held: Held): Promise<Outside> {
  const asked: unknown = JSON.parse((await bodyOf(req, PASS_BYTES)) ?? "null");
  const picture = isGood(key, passIn(asked)) ? held.picture : null;
  return { now: new Date().toISOString(), played: held.played, picture };
}

/** Answers the function that ends it. */
export async function openOutsidePage(
  { key, origin, page, everyMs = 30_000 }: Settings,
  port: number,
): Promise<() => void> {
  if (key.length < 32) throw new Error("Invalid WATCHER_KEY");
  const held: Held = { played: null, picture: null };
  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    for (const [name, value] of Object.entries({
      ...HEADERS,
      "access-control-allow-origin": origin,
    }))
      res.setHeader(name, value);
    switch (`${req.method ?? ""} ${req.url ?? ""}`) {
      case "PUT /picture":
        res.writeHead(await take(req, key, held)).end();
        break;
      case "OPTIONS /live":
        res.writeHead(204).end();
        break;
      case "POST /live":
        res.end(JSON.stringify(await tell(req, key, held)));
        break;
      default:
        res.writeHead(404).end();
    }
  };
  const server = createServer((req, res) => {
    answer(req, res).catch(() => res.writeHead(400).end()); // what was sent is no JSON
  });
  server.listen(port);
  await once(server, "listening");
  const stop = keepTrying(page, everyMs, (played) => {
    held.played = played;
  });
  return () => {
    stop();
    server.close();
    server.closeAllConnections();
  };
}

if (import.meta.main) {
  const { PORT, WATCHER_KEY = "", STAFF_ORIGIN = "", WATCH_PAGE = "" } = process.env;
  await openOutsidePage({ key: WATCHER_KEY, origin: STAFF_ORIGIN, page: WATCH_PAGE }, Number(PORT));
  console.log("the watcher's page is open");
}
