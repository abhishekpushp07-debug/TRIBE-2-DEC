// VD-311 and VD-506: a ticket for whoever watches, and a guest's history joining the account at sign-in.
import { randomUUID } from "node:crypto";
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db, withActor } from "../../db";
import { answer, Refusal } from "./answer";
import { Budget, now } from "./limit";
import {
  asViewer,
  type Claims,
  openDesk,
  sessionEnded,
  sessionOf,
  type TicketDesk,
  tickets,
  ticketText,
} from "./ticket";

const LIFE = 86_400;
/** A phone sends a record every 30 seconds, 2,880 in a whole day, and signals beside them. */
const RECORDS_A_DAY = 8_000;
/** Four hours of watching. */
const FEW = 500;

/**
 * New guests per address and hour. A mobile network puts thousands of people behind one address, so nobody is refused here:
 * after 3,000 the next new guests may say less in a day, until they renew.
 */
export class Mint {
  private readonly budget = new Budget(3_600, 100_000);
  /** The records a new guest may send in a day. An IPv6 line owns a whole /64, so that is one address here. */
  records(address: string): number {
    const line = address.includes(".") ? address : address.split(":").slice(0, 4).join(":");
    return this.budget.take(line, 1, 3_000) === 0 ? RECORDS_A_DAY : FEW;
  }
}
const mint = new Mint();

function ageStep(body: unknown): boolean | null {
  if (typeof body !== "object" || body === null || !("age_confirmed" in body)) return false;
  return typeof body.age_confirmed === "boolean" ? body.age_confirmed : null;
}
interface Standing {
  paused: boolean;
  /** This guest's history went to an account: the phone goes on as a new guest. */
  joined: boolean;
}
async function standingOf(who: Parameters<typeof asViewer>[0]): Promise<Standing> {
  const { rows } = await asViewer(who, (c) =>
    c.query<Standing>(
      `select exists (select from app.watch_spans where viewer_id = $1 and kind = 'pause' and from_ms <= $2 and until_ms > $2) as paused,
         exists (select from app.watch_joins where guest_id = $1) as joined`,
      [who.viewer, now()],
    ),
  );
  return rows[0] ?? { paused: false, joined: false };
}

/** Whom this phone is known as: the account of its session, else the guest of its ticket. */
function knownAs(guest: Claims | null, res: Response): Parameters<typeof asViewer>[0] | null {
  const session = sessionOf(res);
  if (session) return { viewer: session.accountId, session };
  if (sessionEnded(res)) throw new Refusal("SESSION_EXPIRED");
  return guest && { viewer: guest.viewer };
}
async function claimsFor(desk: TicketDesk, req: Request, res: Response) {
  const text = ticketText(req);
  const who = knownAs(desk.guest(text), res);
  const { paused, joined } = who ? await standingOf(who) : { paused: false, joined: false };
  const known = joined ? null : who;
  const claims: Claims = {
    viewer: known?.viewer ?? randomUUID(),
    member: sessionOf(res) !== undefined,
    grown: desk.read(text)?.grown === true, // the step belongs to the device, so any ticket of this phone carries it on
    beacons: known ? RECORDS_A_DAY : mint.records(req.ip ?? ""),
    expires: Math.floor(now() / 1000) + LIFE,
  };
  return { claims, paused };
}
const iso = (second: number) => new Date(second * 1000).toISOString();

@Controller("api/v1/viewer")
export class ViewerController {
  @Post("ticket")
  ticket(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return answer(res, async () => {
      const desk = openDesk();
      const step = ageStep(body);
      if (step === null) throw new Refusal("VALIDATION_FAILED");
      const { claims, paused } = await claimsFor(desk, req, res);
      if (step) claims.grown = true;
      return {
        ticket: desk.make(claims),
        kind: claims.member ? "member" : "guest",
        paused,
        age_confirmed: claims.grown,
        now: iso(claims.expires - LIFE), // for a phone that wants to know how wrong its clock is
        expires_at: iso(claims.expires),
      };
    });
  }

  /** May be sent again: a beacon that reached the guest late is then moved too. */
  @Post("merge")
  merge(@Req() req: Request, @Res() res: Response): Promise<void> {
    return answer(res, async () => {
      const session = sessionOf(res);
      if (!session) throw new Refusal(sessionEnded(res) ? "SESSION_EXPIRED" : "NOT_AUTHENTICATED");
      const guest = tickets()?.guest(ticketText(req));
      if (!guest) throw new Refusal("TICKET_INVALID");
      const { rows } = await withActor(db(), session.ctx, (c) =>
        c.query<{ done: object }>("select app.viewer_merge($1) as done", [guest.viewer]),
      );
      return rows[0]?.done;
    });
  }
}
