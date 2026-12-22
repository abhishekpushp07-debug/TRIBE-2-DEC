// Who shares. Only the live session's account for now: the play lane's ticket check takes the place of `viewersOf` at the
// merge and adds the guest of a live ticket, or, for a member, the guest that member was before.
import type { Request, Response } from "express";
import { signedIn } from "../shared";

/** The viewer ids of one person, the present one first, or null after the refusal has been sent. */
export function viewersOf(res: Response): string[] | null {
  const session = signedIn(res);
  return session && [session.accountId];
}
/** The caller's address without the IPv4-in-IPv6 prefix, for the database's per-network count. */
export const addressOf = (req: Request): string | null =>
  req.ip === undefined ? null : req.ip.replace(/^::ffff:(?=\d+\.)/iu, "");
