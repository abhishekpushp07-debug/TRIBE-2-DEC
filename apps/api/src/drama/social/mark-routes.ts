// Likes, saves, follows and their counts: controllers and contract (VD-508 to VD-511).
import { GONE_REASONS } from "@tribe/policy";
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { CountsController } from "./counts";
import { FollowsController } from "./follows";
import { LikesController } from "./likes";
import { MarksController } from "./marks";

export const MARK_CONTROLLERS: Controllers = [
  MarksController,
  LikesController,
  FollowsController,
  CountsController,
];

const on = shape({ on: flag });
const alerts = oneOf("all", "some", "none");
const bell = { type: "object", additionalProperties: false, properties: { alerts } };
const counts = shape({
  id: text,
  views: maybe("integer"),
  likes: whole,
  saves: whole,
  follows: whole,
  shares: whole,
  comments: maybe("integer"),
});
const marks = shape({
  id: text,
  like: flag,
  save: flag,
  follow: flag,
  alerts: maybe("string"),
});
const kind = oneOf("drama", "channel");
const followed = shape({
  id: text,
  kind,
  name: text,
  alerts,
  newest_at: maybe("string"),
  unseen: maybe("integer"),
});
const reasons = Object.keys(GONE_REASONS);
const left = shape({ id: text, kind, reason: oneOf(...reasons) });
const liked = shape({
  id: text,
  drama_id: text,
  number: maybe("integer"),
  title: maybe("string"),
  gone: { type: ["string", "null"], enum: [...reasons, null] },
});
const after = { after: "next of the last page" };
export const MARK_OPERATIONS: readonly Operation[] = [
  signed("PUT /api/v1/me/dramas/{id}/{mark}", {
    id: "putMark",
    summary: "Set like, save or follow on a drama; a follow may carry the bell",
    body: bell,
    ok: on,
  }),
  signed("DELETE /api/v1/me/dramas/{id}/{mark}", {
    id: "removeMark",
    summary: "Take a like, save or follow back",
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
    summary: "My own marks for up to 50 dramas, episodes, comments or channels",
    query: { ids: "1 to 50 ids, comma separated" },
    ok: shape({ items: list(marks) }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/me/follows", {
    id: "myFollows",
    summary:
      "What I follow, the newest episode on top; what went away stands apart with its reason",
    query: after,
    ok: shape({ items: list(followed), gone: list(left), next: maybe("string") }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/me/likes", {
    id: "myLikes",
    summary: "The episodes I like, the newest like on top",
    query: after,
    ok: page(liked),
    refuses: "VALIDATION_FAILED",
  }),
  signed("PUT /api/v1/me/episodes/{id}/like", {
    id: "likeEpisode",
    summary: "Like an episode",
    ok: on,
  }),
  signed("DELETE /api/v1/me/episodes/{id}/like", {
    id: "unlikeEpisode",
    summary: "Take the like of an episode back",
    ok: on,
  }),
  open("GET /api/v1/public/counts", {
    id: "publicCounts",
    summary: "The numbers of up to 50 dramas, episodes or channels, with the time they were made",
    query: { ids: "1 to 50 ids, comma separated" },
    ok: shape({ items: list(counts), as_of: maybe("string"), views_as_of: maybe("string") }),
    refuses: "VALIDATION_FAILED",
  }),
];
