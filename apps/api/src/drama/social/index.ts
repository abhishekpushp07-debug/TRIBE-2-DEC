// Likes, follows, lists, comments and alerts (VD-508 to VD-524).
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { CountsController } from "./counts";
import { MarksController } from "./marks";

export const CONTROLLERS: Controllers = [MarksController, CountsController];

const on = shape({ on: flag });
const alerts = oneOf("all", "some", "none");
const bell = { type: "object", additionalProperties: false, properties: { alerts } };
const counts = shape({
  likes: whole,
  saves: whole,
  follows: whole,
  shares: whole,
  as_of: maybe("string"),
});
const marks = shape({
  drama_id: text,
  like: flag,
  dislike: flag,
  save: flag,
  follow: flag,
  alerts: maybe("string"),
});
const followed = shape({
  id: text,
  kind: maybe("string"),
  name: maybe("string"),
  alerts,
  gone: flag,
});

export const OPERATIONS: readonly Operation[] = [
  signed("PUT /api/v1/me/dramas/{id}/{mark}", {
    id: "putMark",
    summary: "Set like, dislike, save or follow on a drama; a follow may carry the bell",
    body: bell,
    ok: on,
  }),
  signed("DELETE /api/v1/me/dramas/{id}/{mark}", {
    id: "removeMark",
    summary: "Take a like, dislike, save or follow back",
    ok: on,
  }),
  signed("PUT /api/v1/me/channels/{id}/follow", {
    id: "followChannel",
    summary: "Follow a channel; the body may carry the bell",
    body: bell,
    ok: on,
  }),
  signed("DELETE /api/v1/me/channels/{id}/follow", {
    id: "unfollowChannel",
    summary: "Stop following a channel",
    ok: on,
  }),
  signed("GET /api/v1/me/reactions", {
    id: "myReactions",
    summary: "My own marks for up to 50 dramas",
    query: { dramas: "1 to 50 ids, comma separated" },
    ok: shape({ items: list(marks) }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/me/follows", {
    id: "myFollows",
    summary: "The dramas and channels I follow",
    query: { after: "next of the last page" },
    ok: page(followed),
  }),
  open("GET /api/v1/public/dramas/{id}/counts", {
    id: "dramaCounts",
    summary: "Likes, saves, follows and shares of a drama, a few seconds late",
    ok: counts,
  }),
  open("GET /api/v1/public/channels/{id}/counts", {
    id: "channelCounts",
    summary: "Followers of a channel, a few seconds late",
    ok: counts,
  }),
];
