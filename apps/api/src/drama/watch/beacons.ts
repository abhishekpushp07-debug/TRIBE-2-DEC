// VD-501 and VD-502: POST /api/v1/viewer/beacons. No lookup: the ticket names the viewer, the batch function does the rest.
import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { answer, Refusal } from "./answer";
import { book, store } from "./crowd";
import { gone } from "./gone";
import { now } from "./limit";
import { parseCall } from "./parse";
import { lateTicket, regionOf } from "./ticket";

async function take(req: Request, body: unknown) {
  const claims = lateTicket(req);
  const call = parseCall(body, { claims, region: regionOf(req), now: now() });
  if (!call) throw new Refusal("VALIDATION_FAILED");
  const accepted = call.beacons.length + call.signals.length + call.cards.length;
  if (accepted === 0 && claims.expires <= now() / 1000) throw new Refusal("TICKET_INVALID");
  book(claims, call);
  const heard = accepted > 0 || call.place !== null;
  const place = heard ? await store(claims, call, req.ip ?? "") : null;
  return {
    accepted,
    late: call.late,
    dropped: call.dropped,
    reasons: Object.fromEntries(call.reasons),
    stop: await gone.among(call.beacons.map((b) => b.said.episode)),
    ...(place && { place }),
  };
}

@Controller("api/v1/viewer")
export class BeaconController {
  @Post("beacons")
  beacons(@Req() req: Request, @Body() body: unknown, @Res() res: Response): Promise<void> {
    return answer(res, () => take(req, body));
  }
}
