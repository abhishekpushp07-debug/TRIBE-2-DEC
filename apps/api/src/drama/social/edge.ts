// Stand-in for the catalogue lane's `../edge.ts`: the merge swaps the import. Express adds the ETag and answers 304.
import type { Response } from "express";
import { sendProblem } from "../../problem";

/** Seconds a phone and the edge may keep an answer. */
export interface EdgeRule {
  phone: number;
  edge: number;
}
export async function publicJson<T extends object>(
  res: Response,
  rule: EdgeRule,
  load: () => Promise<T | null>,
): Promise<void> {
  const body = await load();
  const life = `max-age=${String(rule.phone)}, s-maxage=${String(rule.edge)}`;
  res.setHeader("cache-control", `public, ${life}, stale-while-revalidate=${String(rule.edge)}`);
  if (body === null) sendProblem(res, "NOT_FOUND");
  else res.status(200).json(body);
}
