// VD-501 and VD-502: POST /api/v1/viewer/beacons. No lookup: the ticket names the viewer, the batch function does the rest.
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { answer, Refusal } from "./answer";
import { gone } from "./gone";
import { intake } from "./intake";
import { Budget, now } from "./limit";
import { type Call, parseCall } from "./parse";
import { type Claims, lateTicket, regionOf } from "./ticket";

const A_MINUTE = 120;
const minute = new Budget(60, 200_000);
const day = new Budget(86_400, 500_000);

function book({ viewer, beacons }: Claims, call: Call): void {
  const soon = minute.take(viewer, call.sent, A_MINUTE);
  const wait = soon > 0 ? soon : day.take(viewer, call.sent, beacons);
  if (wait > 0) throw new Refusal("RATE_LIMITED", wait);
}

/** What the database did not take costs the phone nothing: it keeps those records and brings them again. */
async function store({ viewer }: Claims, call: Call): Promise<void> {
  const at = now();
  try {
    await intake.add(call);
  } catch (error) {
    for (const budget of [minute, day]) budget.giveBack(viewer, call.sent, at);
    throw error;
  }
}

async function take(req: Request, body: unknown) {
  const claims = lateTicket(req);
  const call = parseCall(body, { claims, region: regionOf(req), now: now() });
  if (!call) throw new Refusal("VALIDATION_FAILED");
  const accepted = call.beacons.length + call.signals.length + call.cards.length;
  if (accepted === 0 && claims.expires <= now() / 1000) throw new Refusal("TICKET_INVALID");
  book(claims, call);
  if (accepted > 0) await store(claims, call);
  return {
    accepted,
    late: call.late,
    dropped: call.dropped,
    reasons: Object.fromEntries(call.reasons),
    stop: await gone.among(call.beacons.map((b) => b.said.episode)),
  };
}

@Controller("api/v1/viewer")
export class BeaconController {
  @Post("beacons")
  beacons(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return answer(res, () => take(req, body));
  }
}
