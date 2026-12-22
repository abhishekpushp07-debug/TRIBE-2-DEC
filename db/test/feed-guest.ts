// A guest with a phone: his ticket, the places kept under it, and the sign-in that gives them to an account.
import assert from "node:assert/strict";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import type { FeedApp } from "./feed-app.ts";
import { Member } from "./feed-member.ts";

/** The key of the viewer tickets in the API that these tests start. */
export const TICKETS = { VIEWER_TICKET_KEYS: "a-key-for-tickets-of-this-test-only" };

export class GuestPhone {
  /** Whose places his are; he has no session. */
  readonly places: Member;
  private readonly ticket: string;
  private readonly api: string;
  private constructor(places: Member, ticket: string, api: string) {
    this.places = places;
    this.ticket = ticket;
    this.api = api;
  }

  static async open(app: FeedApp, api: string): Promise<GuestPhone> {
    const { ticket } = await said(await fetch(`${api}/api/v1/viewer/ticket`, { method: "POST" }));
    const viewer = ticketDesk(TICKETS.VIEWER_TICKET_KEYS).read(ticket)?.viewer ?? "";
    return new GuestPhone(new Member(app, { id: viewer, token: "" }), ticket, api);
  }

  /** The guest signs in: what he watched goes to this account. */
  async join({ account }: Member): Promise<void> {
    const headers = { authorization: `Bearer ${account.token}`, "x-viewer-ticket": this.ticket };
    await said(await fetch(`${this.api}/api/v1/viewer/merge`, { method: "POST", headers }));
  }
}

const hasTicket = (body: unknown): body is { ticket: string } =>
  Object.hasOwn(Object(body), "ticket");

/** What a call answered; only the first one answers a ticket. */
async function said(reply: Response): Promise<{ ticket: string }> {
  const text = await reply.text();
  assert.equal(reply.status, 200, text);
  const body: unknown = JSON.parse(text);
  if (!hasTicket(body)) return { ticket: "" };
  return body;
}
