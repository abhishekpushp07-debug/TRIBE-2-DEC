// VD-311 and VD-506: a ticket for whoever watches, and a guest's history joining the account at sign-in.
import { randomUUID } from "node:crypto";
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { systemClock } from "@tribe/policy";
import { db, withActor } from "../../db";
import { answer, Refusal } from "./answer";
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
/** A phone sends one beacon every 30 seconds, 2,880 in a whole day. */
const BEACONS_A_DAY = 5_000;

/** The Indian state, as the edge works it out from the address; the address itself is never kept. */
function regionOf(req: Request): string {
  const region = String(req.headers["cloudfront-viewer-country-region"]);
  return req.headers["cloudfront-viewer-country"] === "IN" && /^[A-Z]{2}$/u.test(region)
    ? region
    : "";
}
function ageStep(body: unknown): boolean | null {
  if (typeof body !== "object" || body === null || !("age_confirmed" in body)) return false;
  return typeof body.age_confirmed === "boolean" ? body.age_confirmed : null;
}
async function isPaused(who: Parameters<typeof asViewer>[0]): Promise<boolean> {
  const { rows } = await asViewer(who, (c) =>
    c.query<{ paused: boolean }>("select paused from app.watch_settings where viewer_id = $1", [
      who.viewer,
    ]),
  );
  return rows[0]?.paused ?? false;
}

async function claimsFor(desk: TicketDesk, req: Request, res: Response): Promise<Claims> {
  const text = ticketText(req);
  const session = sessionOf(res);
  if (!session && sessionEnded(res)) throw new Refusal("SESSION_EXPIRED");
  const known = session?.accountId ?? desk.guest(text)?.viewer;
  return {
    viewer: known ?? randomUUID(),
    member: session !== undefined,
    paused: known !== undefined && (await isPaused({ viewer: known, ...(session && { session }) })),
    grown: desk.read(text)?.grown ?? false, // the step belongs to the device, so any ticket of this phone carries it on
    beacons: BEACONS_A_DAY,
    region: regionOf(req),
    expires: Math.floor(systemClock.now().getTime() / 1000) + LIFE,
  };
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
      const claims = await claimsFor(desk, req, res);
      if (step) claims.grown = true;
      return {
        ticket: desk.make(claims),
        kind: claims.member ? "member" : "guest",
        paused: claims.paused,
        age_confirmed: claims.grown,
        now: iso(claims.expires - LIFE), // the phone sets its beacon clock by this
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
        c.query<{ moved: number }>("select app.viewer_merge($1) as moved", [guest.viewer]),
      );
      return { moved: rows[0]?.moved ?? 0 };
    });
  }
}
