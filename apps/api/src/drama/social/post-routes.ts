// Shares, posts and polls: controllers and contract (VD-522, VD-523).
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { PollsController } from "./polls";
import { PostsController } from "./posts";
import { ShareController } from "./share";

export const POST_CONTROLLERS: Controllers = [ShareController, PostsController, PollsController];

const votes = { type: ["array", "null"], items: whole };
const post = {
  id: text,
  text,
  drama: { type: ["object", "null"], properties: { id: text, title: text } },
  choices: { type: ["array", "null"], items: text },
  closes_at: maybe("string"),
  votes,
  publish_at: text,
  edited: flag,
};
const own = shape({
  ...post,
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
  }),
  signed("GET /api/v1/creator/posts", {
    id: "myPosts",
    summary: "My posts, planned and waiting ones too",
    query: after,
    ok: page(own),
  }),
  signed("PUT /api/v1/creator/posts/{id}", {
    id: "savePost",
    summary: "Write or change a post; a poll has 2 to 4 choices, fixed from the first vote on",
    body: sent,
    ok: own,
    refuses: "NAME_NEEDED, MOVE_REFUSED or VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/creator/posts/{id}", {
    id: "deletePost",
    summary: "Wipe my post",
    ok: shape({ on: flag }),
  }),
  signed("GET /api/v1/me/polls", {
    id: "myPolls",
    summary: "My vote in up to 20 polls, with the totals of those I voted in",
    query: { ids: "1 to 20 ids, comma separated" },
    ok: shape({ items: list(shape({ id: text, choice: maybe("integer"), votes })) }),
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
