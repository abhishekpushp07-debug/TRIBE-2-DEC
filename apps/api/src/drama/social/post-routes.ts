// Shares, posts, polls and premieres: controllers and contract (VD-522 to VD-524).
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { FollowedPostsController } from "./followed-posts";
import { PollsController } from "./polls";
import { PostsController } from "./posts";
import { PremieresController } from "./premieres";
import { PublicPostsController } from "./public-posts";
import { ShareController } from "./share";

export const POST_CONTROLLERS: Controllers = [
  ShareController,
  PublicPostsController,
  PostsController,
  FollowedPostsController,
  PollsController,
  PremieresController,
];

const votes = { type: ["array", "null"], items: whole };
/** Whole percents that add up to 100; null as long as the votes are. */
const percent = votes;
const play = {
  type: ["object", "null"],
  properties: { base: text, query: text, file: text, expires_at: text },
};
const picture = {
  width: maybe("integer"),
  height: maybe("integer"),
  sizes: { type: ["array", "null"], items: whole },
  play,
};
const post = {
  id: text,
  text,
  drama: { type: ["object", "null"], properties: { id: text, title: text } },
  pictures: list(shape(picture)),
  choices: { type: ["array", "null"], items: text },
  closes_at: maybe("string"),
  votes,
  percent,
  publish_at: text,
  edited: flag,
};
const own = shape({
  ...post,
  pictures: list(shape({ id: text, state: text, reason: maybe("string"), ...picture })),
  state: oneOf("shown", "held", "hidden"),
  reason: maybe("string"),
});
const sent = {
  type: "object",
  required: ["text"],
  additionalProperties: false,
  properties: {
    text,
    drama_id: text,
    pictures: list(shape({ id: text, type: text, bytes: whole })),
    choices: list(text),
    closes_at: text,
    publish_at: text,
  },
};
const after = { after: "next of the last page" };
export const POST_OPERATIONS: readonly Operation[] = [
  signed("POST /api/v1/viewer/share", {
    id: "share",
    summary: "Record a share of a drama or an episode under a link id the phone made",
    body: shape({ target: text, link: text }),
    ok: shape({ link: text }),
    refuses: "VALIDATION_FAILED",
  }),
  open("GET /api/v1/public/links/{link}", {
    id: "sharedLink",
    summary: "Where a shared link leads; never who shared it",
    ok: shape({ drama_id: text, episode_id: maybe("string") }),
  }),
  open("GET /api/v1/public/channels/{id}/posts", {
    id: "channelPosts",
    summary: "A channel's posts, newest first; votes only once a poll has closed",
    query: after,
    ok: page(shape(post)),
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/me/following/posts", {
    id: "followedPosts",
    summary: "The posts of the channels I follow, newest first, of the last 30 days",
    query: after,
    ok: page(shape({ ...post, channel: shape({ id: text, name: text }), new: flag })),
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/creator/posts", {
    id: "myPosts",
    summary: "My posts, planned and waiting ones too, and what each picture waits for",
    query: after,
    ok: page(own),
    refuses: "VALIDATION_FAILED",
  }),
  signed("PUT /api/v1/creator/posts/{id}", {
    id: "savePost",
    summary:
      "Write or change a post: up to 10 pictures, whose ids I make and whose bytes follow at /uploads/{id}; a poll has 2 to 4 choices, fixed from the first vote on",
    body: sent,
    ok: own,
    refuses:
      "NAME_NEEDED, MOVE_REFUSED, CHANNEL_PAUSED, UPLOAD_LIMIT, RULES_NOT_ACCEPTED or VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/creator/posts/{id}", {
    id: "deletePost",
    summary: "Wipe my post",
    ok: shape({ on: flag }),
  }),
  open("GET /api/v1/public/premieres/{id}", {
    id: "premiere",
    summary: "An announced episode: its start, the server's time and whether comments are open",
    ok: shape({
      episode_id: text,
      drama_id: text,
      title: text,
      number: whole,
      starts_at: text,
      started: flag,
      comments_open: flag,
      server_time: text,
    }),
  }),
  signed("PUT /api/v1/creator/episodes/{id}/premiere", {
    id: "announcePremiere",
    summary: "Announce my planned episode as a premiere, an hour ahead at least",
    ok: shape({ on: flag }),
    refuses: "MOVE_REFUSED",
  }),
  signed("DELETE /api/v1/creator/episodes/{id}/premiere", {
    id: "takePremiereBack",
    summary: "Take the premiere back; the plan stays",
    ok: shape({ on: flag }),
  }),
  signed("GET /api/v1/me/polls", {
    id: "myPolls",
    summary: "My vote in up to 20 polls, with the totals of those I voted in",
    query: { ids: "1 to 20 ids, comma separated" },
    ok: shape({ items: list(shape({ id: text, choice: maybe("integer"), votes, percent })) }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("PUT /api/v1/me/polls/{id}", {
    id: "vote",
    summary: "Vote, or change my vote until the poll closes",
    body: shape({ choice: whole }),
    ok: shape({ choice: whole }),
    refuses: "MOVE_REFUSED or VALIDATION_FAILED",
  }),
];
