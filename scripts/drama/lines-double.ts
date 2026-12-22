// TEST-DOUBLE(provider=aws-cloudwatch-logs, paid=yes): the log of the edge function, as FilterLogEvents and PutRetentionPolicy
// show it (version 2014-03-28): pages of one megabyte, a line that can be read some time after it was written, and nothing older
// than the days it was told to keep. A call without a good AWS signature gets nothing.
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { signedByAws, type Settings } from "./purge-double.ts";

interface Row {
  at: number;
  text: string;
}
export interface LogGroup {
  /** One line, as console.log of the function at the edge writes it. */
  write: (line: string) => void;
  /** Everything that lies in the group now. */
  rows: () => readonly Row[];
  /** What was asked, in order. */
  calls: string[];
  /** From now on every call is answered with this status; what comes back makes the group well again. */
  sick: (status: number) => () => void;
  close: () => void;
}
interface Options {
  /** The time in the group; without it the real one. */
  time?: () => number;
  /** So many ms after it was written a line can be read. */
  late?: number;
}
const DAY = 86_400_000;
const PAGE_BYTES = 1_048_576;
const PAGE_EVENTS = 10_000;
/** What the supplier counts for an event besides its text. */
export const EVENT_BYTES = 26;

/** One member of a call's JSON as text, "" when it is not there. */
function textAt(body: unknown, name: string): string {
  const value: unknown = body instanceof Object ? Reflect.get(body, name) : "";
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

/** `until` is the time of the newest line that can be read already. */
function pageOf(rows: readonly Row[], asked: unknown, until: number): object {
  const [start, end] = [Number(textAt(asked, "startTime")), Number(textAt(asked, "endTime"))];
  const word = textAt(asked, "filterPattern");
  const wanted = (row: Row) =>
    row.at >= start && row.at <= Math.min(end, until) && row.text.includes(word);
  const events: object[] = [];
  let n = Number(textAt(asked, "nextToken"));
  for (let bytes = 0; bytes < PAGE_BYTES && events.length < PAGE_EVENTS; n++) {
    const row = rows[n];
    if (row === undefined) return { events, searchedLogStreams: [] };
    if (!wanted(row)) continue;
    const stream = { eventId: String(n).padStart(56, "3"), logStreamName: "a-stream-of-an-edge" };
    events.push({ ...stream, timestamp: row.at, message: row.text });
    bytes += row.text.length + EVENT_BYTES;
  }
  return { events, searchedLogStreams: [], nextToken: String(n) };
}

type Answer = readonly [status: number, body: object];
/** Listens at this address; what comes back ends it. */
async function listen(
  address: string,
  answer: (req: IncomingMessage) => Promise<Answer>,
): Promise<() => void> {
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const [status, body] = await answer(req);
    res
      .writeHead(status, { "content-type": "application/x-amz-json-1.1" })
      .end(JSON.stringify(body));
  };
  const server = createServer((req, res) => {
    serve(req, res).catch((error: unknown) => {
      console.error("a fault of the log double:", error);
      res.writeHead(500).end();
    });
  });
  const { port, hostname } = new URL(address);
  await new Promise<void>((ok) => server.listen(Number(port), hostname, ok));
  return () => {
    server.closeAllConnections();
    server.close();
  };
}

/** Listens at EDGE_LINES_URL and holds the group EDGE_LINES_GROUP. */
export async function startLog(
  env: Settings,
  { time = Date.now, late = 0 }: Options = {},
): Promise<LogGroup> {
  let rows: Row[] = [];
  let [days, status] = [Infinity, 200];
  const calls: string[] = [];
  const kept = () => (rows = rows.filter((row) => row.at > time() - days * DAY));
  const answer = async (req: IncomingMessage): Promise<Answer> => {
    let body = "";
    for await (const part of req) body += String(part);
    const action = String(req.headers["x-amz-target"]).replace("Logs_20140328.", "");
    calls.push(action);
    if (status !== 200) return [status, {}];
    if (!signedByAws(req, body, { env, service: "logs" })) return [400, {}];
    const asked: unknown = JSON.parse(body);
    if (textAt(asked, "logGroupName") !== env.EDGE_LINES_GROUP) return [400, {}];
    if (action === "PutRetentionPolicy") days = Number(textAt(asked, "retentionInDays"));
    return [200, action === "FilterLogEvents" ? pageOf(kept(), asked, time() - late) : {}];
  };
  return {
    write: (line) => {
      rows.push({ at: time(), text: `${randomBytes(41).toString("base64url")}== ${line}` });
    },
    rows: kept,
    calls,
    sick: (code) => {
      status = code;
      return () => {
        status = 200;
      };
    },
    close: await listen(env.EDGE_LINES_URL ?? "", answer),
  };
}
