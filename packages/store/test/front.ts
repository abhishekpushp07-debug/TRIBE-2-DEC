// One door in front of the store under test, whichever it is: the double, or a real S3 server when STORE_TEST_ENDPOINT names
// one. The door passes every byte on, notes the calls and can lose an answer after the store has done the work.
import { once } from "node:events";
import { createServer, request, type IncomingMessage, type Server } from "node:http";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { strictStore } from "./s3-double.ts";
import { KEY_ID, REGION, SECRET } from "./signature.ts";

type Match = (req: IncomingMessage) => boolean;
type Settings = Record<
  "STORE_ENDPOINT" | "STORE_REGION" | "STORE_BUCKET" | "STORE_KEY_ID" | "STORE_SECRET",
  string
>;
export interface Front {
  /** The five STORE_ keys, as the programs read them. */
  env: Settings;
  calls: string[];
  /** Answers to matching requests are lost until the returned function is called. */
  lose: (match: Match) => () => void;
  close: () => void;
}

async function listen(server: Server): Promise<string> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const at = server.address();
  if (at === null || typeof at === "string") throw new Error("No port");
  return `http://127.0.0.1:${at.port}`;
}

function doorTo(target: string, calls: string[], lost: Set<Match>): Server {
  return createServer((req, res) => {
    const path = req.url ?? "";
    calls.push(`${req.method ?? ""} ${path}`);
    const gone = [...lost].some((match) => match(req));
    const options = { method: req.method, headers: req.headers, agent: false };
    const onward = request(target + path, options, (reply) => {
      if (gone) {
        reply.resume().on("end", () => res.destroy());
        return;
      }
      res.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(res);
    });
    onward.on("error", () => res.destroy());
    req.on("close", () => {
      if (!req.complete) onward.destroy();
    });
    req.pipe(onward);
  });
}

async function makeBucket(env: Settings): Promise<void> {
  const client = new S3Client({
    endpoint: env.STORE_ENDPOINT,
    region: env.STORE_REGION,
    credentials: { accessKeyId: env.STORE_KEY_ID, secretAccessKey: env.STORE_SECRET },
    forcePathStyle: true,
  });
  await client.send(new CreateBucketCommand({ Bucket: env.STORE_BUCKET }));
  client.destroy();
}

export async function front(): Promise<Front> {
  const double = strictStore();
  const target = process.env.STORE_TEST_ENDPOINT ?? (await listen(double));
  const [calls, lost]: [string[], Set<Match>] = [[], new Set()];
  const door = doorTo(target, calls, lost);
  const env = {
    STORE_ENDPOINT: await listen(door),
    STORE_REGION: REGION,
    STORE_BUCKET: `masters-${Date.now().toString(36)}-${process.pid}`,
    STORE_KEY_ID: KEY_ID,
    STORE_SECRET: SECRET,
  };
  await makeBucket(env);
  const lose = (match: Match) => {
    lost.add(match);
    return () => lost.delete(match);
  };
  const close = () => {
    for (const server of [door, double]) {
      server.closeAllConnections();
      server.close();
    }
  };
  return { env, calls, lose, close };
}

/** Answers every call after a second that it holds nothing, and remembers how many it held at once. */
export async function slowStore(): Promise<{ url: string; most: () => number; close: () => void }> {
  let [busy, most] = [0, 0];
  const server = createServer((_req, res) => {
    most = Math.max(most, ++busy);
    setTimeout(() => {
      busy--;
      res.writeHead(404).end();
    }, 1000);
  });
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  return { url: await listen(server), most: () => most, close };
}
