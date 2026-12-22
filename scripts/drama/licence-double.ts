// TEST-DOUBLE(provider=licence server, paid=yes): gives the key of a sealed drama to whoever shows a good permit of our API, in the
// form of the browsers' own Clear Key licence (W3C Encrypted Media Extensions 9.1.4), with the second it ends beside it. It
// listens on this machine alone.
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { contentKey } from "../../apps/worker/src/media/seal.ts";

export { contentKey } from "../../apps/worker/src/media/seal.ts";

interface Settings {
  /** What signs our permits: the API's own LICENCE_KEY. */
  LICENCE_KEY: string;
  /** What the content keys come out of: the media worker's own seed. */
  MEDIA_SEAL_SEED: string;
}
export interface Licences {
  url: string;
  close: () => Promise<void>;
}
interface Permit {
  keys: string[];
  exp: number;
}

/** What stands under a name in a JSON text, as a list of texts. */
function textsAt(json: string, name: string): string[] {
  const value: unknown = JSON.parse(json);
  const found: unknown =
    typeof value === "object" && value !== null ? Reflect.get(value, name) : [];
  return Array.isArray(found) ? found.map(String) : [String(found)];
}
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** What a permit says, or null when it is not ours or is over. */
function opened(permit: string, key: string, now: number): Permit | null {
  const cut = Math.max(0, permit.lastIndexOf("."));
  const mark = createHmac("sha256", key).update(permit.slice(0, cut)).digest("base64url");
  if (!same(permit.slice(cut + 1), mark)) return null;
  const said = Buffer.from(String(permit.split(".")[1]), "base64url").toString();
  const exp = Number(textsAt(said, "exp"));
  return exp > now / 1000 ? { keys: textsAt(said, "keys"), exp } : null;
}

async function answer(
  req: IncomingMessage,
  res: ServerResponse,
  [cfg, now]: [Settings, number],
): Promise<void> {
  let text = "";
  for await (const part of req) text += String(part);
  const asked = textsAt(text, "kids").map((kid) => {
    const id = Buffer.from(kid, "base64url").toString("hex");
    const k = contentKey(cfg.MEDIA_SEAL_SEED, id).toString("base64url");
    return { id, key: { kty: "oct", kid, k } };
  });
  const shown = (req.headers.authorization ?? "").replace("Bearer ", "");
  const permit = opened(shown, cfg.LICENCE_KEY, now);
  if (!permit || !asked.every(({ id }) => permit.keys.includes(id))) {
    res.writeHead(403).end();
    return;
  }
  const expires_at = new Date(permit.exp * 1000).toISOString();
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ keys: asked.map(({ key }) => key), type: "temporary", expires_at }));
}

/** `clock` lets a test show a permit after its end. */
export async function startLicences(cfg: Settings, clock = Date.now): Promise<Licences> {
  const server = createServer((req, res) => {
    answer(req, res, [cfg, clock()]).catch(() => res.writeHead(400).end());
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const at = server.address();
  const url = `http://127.0.0.1:${typeof at === "object" && at ? at.port : 0}`;
  return {
    url,
    close: () =>
      new Promise((done) =>
        server.close(() => {
          done();
        }),
      ),
  };
}
