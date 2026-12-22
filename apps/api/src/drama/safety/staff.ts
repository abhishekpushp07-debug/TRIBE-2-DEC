// The two doors of the safety endpoints: a member with a live session in the app, and staff with a session of their own
// (VD-721). MAY is the whole table of what each role may do; the database checks the same roles again.
import type { Response } from "express";
import type { PoolClient } from "pg";
import type { ErrorCode } from "@tribe/policy";
import { type ActorContext, db, resolveContext, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { tokenHash } from "../../session";
import { extraIn, refusal, sessionOf, signedIn } from "../shared";
import { answering } from "./kit";

export type Work = (c: PoolClient) => Promise<object | null>;
type Role = "reviewer" | "senior" | "child_safety" | "admin" | "editor";
interface Line {
  roles: readonly Role[];
  status?: number;
}
const READERS = ["reviewer", "senior", "child_safety"] as const;
const lines = <K extends string>(table: Record<K, Line>): Record<K, Line> => table;
export const MAY = lines({
  listCases: { roles: READERS },
  openCase: { roles: READERS, status: 201 },
  getCase: { roles: READERS },
  getCaseAccess: { roles: READERS },
  claimCase: { roles: READERS },
  decideCase: { roles: READERS },
  outsideCase: { roles: READERS },
  listCaseFiles: { roles: READERS },
  readHolds: { roles: READERS },
  listAppeals: { roles: READERS },
  getAppeal: { roles: READERS },
  takeAppeal: { roles: READERS },
  takeNextAppeal: { roles: READERS },
  decideAppeal: { roles: READERS },
  listDuty: { roles: [...READERS, "admin"] },
  saveDuty: { roles: ["admin"] },
  enterOrder: { roles: ["reviewer", "senior"], status: 201 },
  addPaper: { roles: ["reviewer", "senior"] },
  labelDrama: { roles: ["reviewer", "senior"] },
  rateDrama: { roles: ["reviewer", "senior"] },
  takeOutWord: { roles: ["reviewer", "senior"], status: 201 },
  getMonthlyReport: { roles: ["senior", "admin"] },
  publishRules: { roles: ["admin"], status: 201 },
  liftRestriction: { roles: ["senior"] },
  undoHides: { roles: ["senior"] },
  setLegalHold: { roles: ["admin"], status: 201 },
  endLegalHold: { roles: ["admin"] },
  inviteStaff: { roles: ["admin"], status: 201 },
  endStaffSessions: { roles: ["admin"] },
  listStaffRoles: { roles: ["admin"] },
  askStaffRole: { roles: ["admin"], status: 201 },
  giveStaffRole: { roles: ["admin"] },
  endStaffRole: { roles: ["admin"] },
  openLive: { roles: ["senior", "admin"], status: 201 },
  readLive: { roles: ["senior", "admin"] },
  splitLive: { roles: ["senior", "admin"] },
  getPicks: { roles: ["editor"] },
  setPicks: { roles: ["editor"] },
});
export type Act = keyof typeof MAY;

/** The first reviewer's try: the database has written it down and changed nothing. */
const isPart = (out: object): boolean => "refused" in out && out.refused === "SAME_REVIEWER";
function send(res: Response, out: object | null, status: number): void {
  if (out === null) sendProblem(res, "NOT_FOUND");
  else if (isPart(out)) sendProblem(res, "SAME_REVIEWER");
  else res.status(status).json(out);
}
/** Runs `work` as the caller in one transaction and sends its value; null is NOT_FOUND. */
export async function asMember(res: Response, work: Work, status = 200): Promise<void> {
  const session = signedIn(res);
  if (session === null) return;
  await answering(res, async () => {
    send(res, await withActor(db(), session.ctx, work), status);
  });
}

export interface Desk {
  session: string;
  ctx: ActorContext;
}
const BEARER = /^Bearer ([A-Za-z0-9_-]{32,128})$/u;
/** The live staff session behind the request, or null. The app's own token opens nothing here. */
export async function deskOf(res: Response): Promise<Desk | null> {
  const token = BEARER.exec(res.req.headers.authorization ?? "")?.[1];
  if (token === undefined) return null;
  const { rows } = await db().query<{ session_id: string; account_id: string; epoch: string }>(
    "select * from app.staff_whois($1)",
    [tokenHash(token)],
  );
  const [s] = rows;
  if (s === undefined) return null;
  const ctx = resolveContext({ actorId: s.account_id, sessionEpoch: Number(s.epoch) });
  return { session: s.session_id, ctx };
}
export const atDesk = <T>(desk: Desk, work: (c: PoolClient) => Promise<T>): Promise<T> =>
  withActor(db(), desk.ctx, async (c) => {
    await c.query("select set_config('try.staff_session', $1, true)", [desk.session]);
    return await work(c);
  });

async function hasRole(c: PoolClient, act: Act): Promise<boolean> {
  const sql = "select app.has_role(variadic $1::text[]) as may";
  const { rows } = await c.query<{ may: boolean }>(sql, [MAY[act].roles]);
  return rows[0]?.may === true;
}
/** Whether the caller may do this, for work before the transaction of the act itself. Nothing is sent. */
export async function may(res: Response, act: Act): Promise<boolean> {
  const desk = await deskOf(res);
  return desk !== null && (await atDesk(desk, (c) => hasRole(c, act)));
}
/** A refused try is written down after its own transaction was rolled back. */
async function refuse(res: Response, desk: Desk, [act, code]: [Act, ErrorCode]): Promise<void> {
  const id = res.req.params.id;
  const args = [typeof id === "string" && id.length === 36 ? id : null, `${act}_${code}`];
  await atDesk(desk, (c) => c.query("select app.staff_refused($1::uuid, $2)", args));
  sendProblem(res, code);
}
const LOGGED: readonly ErrorCode[] = ["FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED"];

/** One staff act behind its line in MAY. */
export async function asStaff(res: Response, act: Act, work: Work): Promise<void> {
  const desk = await deskOf(res);
  if (desk === null) {
    // To someone signed in to the app this page does not exist.
    sendProblem(res, sessionOf(res) === null ? "SESSION_EXPIRED" : "NOT_FOUND");
    return;
  }
  const line: Line = MAY[act];
  try {
    const out = await atDesk(desk, async (c) =>
      (await hasRole(c, act)) ? { value: await work(c) } : null,
    );
    if (out === null) await refuse(res, desk, [act, "FORBIDDEN"]);
    else send(res, out.value, line.status ?? 200);
  } catch (error) {
    const code = refusal(error);
    if (code === undefined) throw error;
    if (LOGGED.includes(code)) await refuse(res, desk, [act, code]);
    else sendProblem(res, code, extraIn(error));
  }
}

/** Work of one statement whose first row is the answer. */
export const oneRow =
  (sql: string, args: readonly unknown[]): Work =>
  async (c) => {
    const { rows } = await c.query<Record<string, unknown>>(sql, [...args]);
    return rows[0] ?? null;
  };
/** An act that tells a creator about it: their notice names the episode and the second that staff saw. */
export const seenAt =
  (place: { episode: string; second?: number | undefined } | undefined, work: Work): Work =>
  async (c) => {
    const sql =
      "select set_config('try.seen_episode', $1, true), set_config('try.seen_second', $2, true)";
    if (place !== undefined) await c.query(sql, [place.episode, String(place.second ?? "")]);
    return await work(c);
  };
/** Work of one statement whose rows are the answer's items. */
export const allRows =
  (sql: string, args: readonly unknown[] = []): Work =>
  async (c) => ({ items: (await c.query<Record<string, unknown>>(sql, [...args])).rows });
