// A stand-in for the catalogue lane's drama/edge.ts with the same call, until both meet: then this file goes and next.ts imports
// that one. It sends what that one sends, but keeps no copy in the process and joins no identical reads.
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { log } from "../../log";
import { sendProblem } from "../../problem";

const RULES = {
  episodes: "public, max-age=10, s-maxage=30, stale-while-revalidate=10, stale-if-error=86400",
  missing: "public, max-age=5, s-maxage=10, stale-while-revalidate=5, stale-if-error=60",
};
type Load = () => Promise<object | null>;

/** The one 404 of every public route: the fixed correlation id keeps the bytes the same for everyone. */
export function missing(res: Response): void {
  res.removeHeader("x-correlation-id");
  const headers = { "cache-control": RULES.missing };
  sendProblem(res, "NOT_FOUND", { correlationId: "public" }, headers);
}

const holds = (header = "", etag: string) =>
  header.split(",").some((tag) => tag.trim().replace(/^W\//u, "") === etag);

/** The same status, headers and bytes for everyone. `key` names the answer, so it holds every input of `load`. */
export async function publicJson(
  req: Request,
  res: Response,
  ...[key, rule, load]: [key: string, rule: "episodes", load: Load]
): Promise<void> {
  try {
    const body = await load();
    if (!body) {
      missing(res);
      return;
    }
    const bytes = Buffer.from(JSON.stringify(body));
    const etag = `"${createHash("sha256").update(bytes).digest("base64url")}"`;
    res.removeHeader("x-correlation-id"); // it would name the first caller in every cached copy
    res.setHeader("cache-control", RULES[rule]);
    res.setHeader("etag", etag);
    if (holds(req.headers["if-none-match"], etag)) res.status(304).end();
    else res.status(200).type("json").send(bytes);
  } catch (error) {
    log("public_read_failed", { key, error: error instanceof Error ? error.message : "error" });
    sendProblem(res, "DB_UNAVAILABLE", {}, { "cache-control": "no-store", "retry-after": "5" });
  }
}
