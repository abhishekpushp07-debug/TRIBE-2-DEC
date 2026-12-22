// One door in front of the store under test, whichever it is: the double, or a real S3 server when STORE_TEST_ENDPOINT names
// one. The door passes every byte on, notes the calls and can lose an answer after the store has done the work.
import { once } from "node:events";
import { createServer, request, type IncomingMessage, type Server } from "node:http";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { strictStore } from "./s3-double.ts";
import { EDGE_ID, EDGE_SECRET, KEY_ID, REGION, SECRET } from "./signature.ts";

type Match = (req: IncomingMessage) => boolean;
type Settings = Record<
  "STORE_ENDPOINT" | "STORE_REGION" | "STORE_BUCKET" | "STORE_KEY_ID" | "STORE_SECRET",
  string
>;
export interface Front {
  /** The five STORE_ keys, as the programs read them. */
  env: Settings;
  /** The same bucket, opened with the edge's own key. */
  edge: Settings;
  calls: string[];
  /** Matching requests are refused with this text before the store sees them, until the returned function is called. */
  plant: (match: Match, text: string) => () => void;
  /** Answers to matching requests are lost until the returned function is called. */
  lose: (match: Match) => () => void;
  /** Every join takes this long and looks as on a real server, until the returned function is called. */
  slowJoin: (ms: number) => () => void;
  /** Every answer takes this long, until the returned function is called: it gives the most calls that stood here at once. */
  slow: (ms: number) => () => number;
  close: () => void;
}

async function listen(server: Server): Promise<string> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const at = server.address();
  if (at === null || typeof at === "string") throw new Error("No port");
  return `http://127.0.0.1:${at.port}`;
}

interface Faults {
  lost: Set<Match>;
  planted: Map<Match, string>;
  joinMs: number;
  /** When the join of each file began, by its path. */
  joins: Map<string, number>;
  slowMs: number;
  busy: number;
  most: number;
}
interface Said {
  status: number;
  text: string;
}
const pathOf = (req: IncomingMessage) => (req.url ?? "").split("?")[0] ?? "";
/** What a real server says while it joins a file: first no parts, then no upload, and no file before the end. */
function whileJoining(req: IncomingMessage, { joinMs, joins }: Faults): Said | undefined {
  const began = joins.get(pathOf(req));
  if (began === undefined) return undefined;
  if (req.method === "GET" && Date.now() - began < joinMs / 2) {
    return {
      status: 200,
      text: "<ListPartsResult><IsTruncated>false</IsTruncated></ListPartsResult>",
    };
  }
  return { status: 404, text: "<Error><Code>NoSuchUpload</Code></Error>" };
}
function instead(req: IncomingMessage, faults: Faults): Said | undefined {
  const text = [...faults.planted].find(([match]) => match(req))?.[1];
  return text === undefined ? whileJoining(req, faults) : { status: 400, text };
}
/** Notes the join that this request begins, and gives the time its answer is held back. */
function joinTime(req: IncomingMessage, { joinMs, joins }: Faults): number {
  if (joinMs === 0 || req.method !== "POST" || !(req.url ?? "").includes("uploadId=")) return 0;
  joins.set(pathOf(req), Date.now());
  return joinMs;
}
function doorTo(target: string, calls: string[], faults: Faults): Server {
  return createServer((req, res) => {
    const path = req.url ?? "";
    calls.push(`${req.method ?? ""} ${path}`);
    faults.most = Math.max(faults.most, ++faults.busy);
    res.on("close", () => faults.busy--);
    const said = instead(req, faults);
    if (said) {
      req.resume().on("end", () => res.writeHead(said.status).end(said.text));
      return;
    }
    const held = joinTime(req, faults);
    const gone = [...faults.lost].some((match) => match(req));
    const options = { method: req.method, headers: req.headers, agent: false };
    const onward = request(target + path, options, (reply) => {
      if (gone) {
        reply.resume().on("end", () => res.destroy());
        return;
      }
      setTimeout(() => {
        if (held > 0) faults.joins.delete(pathOf(req));
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(res);
      }, held + faults.slowMs);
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

function switches(faults: Faults): Pick<Front, "lose" | "plant" | "slowJoin" | "slow"> {
  const lose = (match: Match) => {
    faults.lost.add(match);
    return () => faults.lost.delete(match);
  };
  const plant = (match: Match, text: string) => {
    faults.planted.set(match, text);
    return () => faults.planted.delete(match);
  };
  const slowJoin = (ms: number) => {
    faults.joinMs = ms;
    return () => {
      faults.joinMs = 0;
    };
  };
  const slow = (ms: number) => {
    Object.assign(faults, { slowMs: ms, most: 0 });
    return () => {
      faults.slowMs = 0;
      return faults.most;
    };
  };
  return { lose, plant, slowJoin, slow };
}

export async function front(): Promise<Front> {
  const double = strictStore();
  const target = process.env.STORE_TEST_ENDPOINT ?? (await listen(double));
  const calls: string[] = [];
  const still = { joinMs: 0, slowMs: 0, busy: 0, most: 0 };
  const faults: Faults = { lost: new Set(), planted: new Map(), joins: new Map(), ...still };
  const door = doorTo(target, calls, faults);
  const env = {
    STORE_ENDPOINT: await listen(door),
    STORE_REGION: REGION,
    STORE_BUCKET: `masters-${Date.now().toString(36)}-${process.pid}`,
    STORE_KEY_ID: KEY_ID,
    STORE_SECRET: SECRET,
  };
  await makeBucket(env);
  const edge = { ...env, STORE_KEY_ID: EDGE_ID, STORE_SECRET: EDGE_SECRET };
  const close = () => {
    for (const server of [door, double]) {
      server.closeAllConnections();
      server.close();
    }
  };
  return { env, edge, calls, close, ...switches(faults) };
}

interface Other {
  url: string;
  /** How many calls it ever held at once. */
  most: () => number;
  close: () => void;
}
/** A store that holds nothing and says so after `wait` ms, or that never answers at all. */
export async function slowStore(wait?: number): Promise<Other> {
  let [busy, most] = [0, 0];
  const server = createServer((_req, res) => {
    most = Math.max(most, ++busy);
    if (wait === undefined) return;
    setTimeout(() => {
      busy--;
      res.writeHead(404).end();
    }, wait);
  });
  const close = () => {
    server.closeAllConnections();
    server.close();
  };
  return { url: await listen(server), most: () => most, close };
}
