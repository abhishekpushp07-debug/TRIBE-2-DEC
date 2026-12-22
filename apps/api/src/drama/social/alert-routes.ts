// The inbox, alerts and phones: their controllers and their contract (VD-518 to VD-521).
import type { Controllers, Operation } from "../shared";
import { AlertSettingsController } from "./alert-settings";
import { flag, list, maybe, oneOf, shape, signed, text, whole } from "./contract";
import { DevicesController } from "./devices";
import { InboxController } from "./inbox";

export const ALERT_CONTROLLERS: Controllers = [
  InboxController,
  DevicesController,
  AlertSettingsController,
];

const on = shape({ on: flag });
const KINDS = "reply mention heart strike decision live held failed premiere sign_in".split(" ");
const entry = shape({
  id: text,
  kind: oneOf(...KINDS),
  comment_id: maybe("string"),
  parent_id: maybe("string"),
  episode_id: maybe("string"),
  drama_id: maybe("string"),
  text: maybe("string"),
  note: text,
  new: flag,
  created_at: text,
  by: maybe("string"),
});
const release = shape({
  drama_id: text,
  title: text,
  episode_id: text,
  first: whole,
  last: whole,
  count: whole,
  released_at: text,
  new: flag,
});

const clock = { type: "string", description: "HH:MM on the phone's own clock" };
const choices = {
  hours: oneOf("quiet", "always", "digest"),
  quiet_from: clock,
  quiet_until: clock,
  digest_time: clock,
  episodes: flag,
  premieres: flag,
  replies: flag,
  mentions: flag,
  hearts: flag,
  live: flag,
  held: flag,
  failed: flag,
};
/** One line for each post of a channel whose bell is on All. */
const line = shape({
  id: text,
  channel: shape({ id: text, name: text }),
  text,
  publish_at: text,
  new: flag,
});

export const ALERT_OPERATIONS: readonly Operation[] = [
  signed("GET /api/v1/me/inbox", {
    id: "myInbox",
    summary:
      "Replies, mentions, hearts and notices about my channel, newest first, and how many are unread; a view holds its kinds alone and counts them alone",
    query: { after: "next of the last page", view: "replies or channel" },
    ok: shape({ unread: whole, items: list(entry), next: maybe("string") }),
  }),
  signed("PUT /api/v1/me/inbox/seen", {
    id: "seenInbox",
    summary: "Everything up to a moment is read, entries and releases; without one, up to now",
    body: { type: "object", additionalProperties: false, properties: { read_at: text } },
    ok: on,
  }),
  signed("GET /api/v1/me/alerts", {
    id: "myAlerts",
    summary:
      "New episodes of what I follow in the last 30 days, what came out together as one line, and the posts of channels whose bell is on All",
    ok: shape({ items: list(release), posts: list(line) }),
  }),
  signed("PUT /api/v1/me/devices", {
    id: "keepDevice",
    summary: "This phone's push address and time zone, for the session that is signed in on it",
    body: shape({ token: text, zone: text }),
    ok: shape({ id: text }),
    refuses: "VALIDATION_FAILED or PUSH_UNAVAILABLE",
  }),
  signed("GET /api/v1/me/alert-settings", {
    id: "myAlertSettings",
    summary: "When my phones may ring and about what; safety says why its notices have no switch",
    ok: shape({ ...choices, safety: shape({ on: flag, why: text }) }),
  }),
  signed("PATCH /api/v1/me/alert-settings", {
    id: "setAlertSettings",
    summary: "Change some of my alert settings, for all my phones from the next message on",
    body: { type: "object", additionalProperties: false, properties: choices },
    ok: shape({ ...choices, safety: shape({ on: flag, why: text }) }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/me/devices/{id}", {
    id: "forgetDevice",
    summary: "No more pushes to this phone",
    ok: on,
  }),
];
