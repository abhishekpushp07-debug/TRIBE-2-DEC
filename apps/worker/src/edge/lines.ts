// VD-319.10: the lines of the edge function, read from the supplier's log a minute and a half after they were written. CloudWatch
// Logs as documented in December 2026: FilterLogEvents and PutRetentionPolicy of version 2014-03-28.
import { type Config, systemClock } from "@tribe/policy";
import { each } from "@tribe/store";
import { needEdge, type PurgeConfig, signV4 } from "../watch/edge";

type Take = (line: string) => void;
export interface Lines {
  /** The supplier throws the lines away after one day. */
  keepOneDay: () => Promise<void>;
  /** Every line that was written between two moments, in ms. */
  read: (from: number, to: number, take: Take) => Promise<void>;
}
type LinesConfig = PurgeConfig & Pick<Config, "EDGE_LINES_GROUP" | "EDGE_LINES_URL">;

/** Its code is what the worker's own log says of a failed look. */
class LogError extends Error {
  readonly code: string;
  constructor(action: string, status: number) {
    super(`the edge's log answered ${action} with ${status}`);
    this.code = `${action}_${status}`;
  }
}
const CALL_MS = 20_000;
/** One signed call about the edge's log. */
function caller(cfg: LinesConfig): (action: string, more: object) => Promise<string> {
  const url = cfg.EDGE_LINES_URL || "https://logs.us-east-1.amazonaws.com/";
  const login = { id: cfg.EDGE_PURGE_KEY_ID, secret: cfg.EDGE_PURGE_SECRET };
  return async (action, more) => {
    const body = JSON.stringify({ logGroupName: cfg.EDGE_LINES_GROUP, ...more });
    const target = `Logs_20140328.${action}`;
    const headers = signV4(
      { method: "POST", url, type: "application/x-amz-json-1.1", body, target },
      { ...login, region: "us-east-1", service: "logs" },
      systemClock.now(),
    );
    const signal = AbortSignal.timeout(CALL_MS);
    const answer = await fetch(url, { method: "POST", headers, body, signal });
    if (!answer.ok) throw new LogError(action, answer.status);
    return answer.text();
  };
}

/** The supplier's own words: a page may be empty and still name the next one. */
interface Page {
  events?: { message?: string }[];
  nextToken?: string;
}
const isPage = (value: unknown): value is Page => value instanceof Object;

const FIND = "FilterLogEvents";
// A page holds one megabyte, and the minute of a million viewers has two hundred of them: its parts are read side by side.
const PART = 10_000;
const AT_ONCE = 4;

/** Null: no log is named, so nobody looks for shared passes. A missing key stops the worker by its name. */
export function openLines(cfg: LinesConfig): Lines | null {
  if (!cfg.EDGE_LINES_GROUP) return null;
  needEdge(cfg, ["EDGE_PURGE_KEY_ID", "EDGE_PURGE_SECRET"]);
  const call = caller(cfg);
  const pages = async (span: object, take: Take): Promise<void> => {
    const page: unknown = JSON.parse(await call(FIND, span));
    if (!isPage(page)) throw new LogError(FIND, 200);
    for (const { message = "" } of page.events ?? []) take(message);
    const { nextToken } = page;
    if (nextToken !== undefined) await pages({ ...span, nextToken }, take);
  };
  return {
    keepOneDay: async () => {
      await call("PutRetentionPolicy", { retentionInDays: 1 });
    },
    read: (from, to, take) => {
      const parts = Array.from(
        { length: Math.ceil((to - from) / PART) },
        (_, i) => from + i * PART,
      );
      const part = (startTime: number) => {
        const endTime = Math.min(startTime + PART, to) - 1; // the supplier takes the last ms in
        return pages({ filterPattern: "pass", startTime, endTime }, take);
      };
      return each(parts, part, AT_ONCE);
    },
  };
}
