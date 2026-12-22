// Comments, the creator's tools and blocks: their controllers and their contract (VD-514 to VD-517).
import type { Controllers, Operation } from "../shared";
import { BlocksController } from "./blocks";
import { CommentRulesController } from "./comment-rules";
import { CommentsController } from "./comments";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { CreatorCommentsController } from "./creator";
import { PublicCommentsController } from "./public-comments";

export const COMMENT_CONTROLLERS: Controllers = [
  PublicCommentsController,
  CommentsController,
  CreatorCommentsController,
  CommentRulesController,
  BlocksController,
];

const by = { type: ["object", "null"], properties: { name: text, handle: maybe("string") } };
const face = {
  id: text,
  deleted: flag,
  text,
  by,
  creator: flag,
  likes: whole,
  replies: whole,
  pinned: flag,
  hearted: flag,
  edited: flag,
  created_at: text,
};
const comments = page(shape(face));
const mine = shape({
  id: text,
  parent_id: maybe("string"),
  text,
  edited: flag,
  created_at: text,
});
const waiting = shape({
  id: text,
  drama_id: text,
  episode_id: text,
  parent_id: maybe("string"),
  text,
  reason: maybe("string"),
  by: maybe("string"),
  created_at: text,
});
const on = shape({ on: flag });
const words = shape({ words: list(text) });
const level = shape({ level: oneOf("none", "basic", "strict", "all") });
const after = "next of the last page";
const sent = {
  type: "object",
  required: ["id", "text"],
  additionalProperties: false,
  properties: { id: text, text, parent_id: text },
};

export const COMMENT_OPERATIONS: readonly Operation[] = [
  open("GET /api/v1/public/episodes/{id}/comments", {
    id: "episodeComments",
    summary:
      "Comments on an episode, 20 a page, the same for everyone; the creator's pin comes first",
    query: { order: "top (default) or newest", after },
    ok: shape({ open: flag, count: whole, items: list(shape(face)), next: maybe("string") }),
  }),
  open("GET /api/v1/public/comments/{id}", {
    id: "oneComment",
    summary: "One shown comment; a reply comes with the comment it stands under",
    ok: shape({
      episode_id: text,
      drama_id: text,
      comment: shape(face),
      reply: { anyOf: [shape(face), { type: "null" }] },
    }),
  }),
  open("GET /api/v1/public/comments/{id}/replies", {
    id: "commentReplies",
    summary: "The replies to a comment, oldest first",
    query: { after },
    ok: comments,
  }),
  signed("POST /api/v1/episodes/{id}/comments", {
    id: "postComment",
    summary: "Comment on an episode I can watch, under an id the phone made",
    body: sent,
    ok: mine,
    refuses: "NAME_NEEDED, EPISODE_LOCKED, MOVE_REFUSED, FORBIDDEN or VALIDATION_FAILED",
  }),
  signed("GET /api/v1/me/comments", {
    id: "myComments",
    summary:
      "My comments on one episode, and the ids there that I liked or that people I blocked wrote",
    query: { episode: "the episode" },
    ok: shape({ items: list(mine), liked: list(text), blocked: list(text) }),
  }),
  signed("PATCH /api/v1/me/comments/{id}", {
    id: "editComment",
    summary: "Change my comment within 15 minutes",
    body: shape({ text }),
    ok: mine,
    refuses: "MOVE_REFUSED or VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/me/comments/{id}", {
    id: "deleteComment",
    summary: "Wipe my comment; its replies stay",
    ok: on,
  }),
  signed("PUT /api/v1/me/comments/{id}/like", {
    id: "likeComment",
    summary: "Like a comment",
    ok: on,
  }),
  signed("DELETE /api/v1/me/comments/{id}/like", {
    id: "unlikeComment",
    summary: "Take the like of a comment back",
    ok: on,
  }),
  signed("PUT /api/v1/me/comments/{id}/block", {
    id: "blockWriter",
    summary: "Block the writer of a comment; for a creator this covers all their dramas",
    ok: on,
  }),
  signed("GET /api/v1/me/blocks", {
    id: "myBlocks",
    summary: "Whom I blocked",
    ok: shape({ items: list(shape({ id: text, name: maybe("string"), created_at: text })) }),
  }),
  signed("DELETE /api/v1/me/blocks/{id}", { id: "unblock", summary: "Lift a block", ok: on }),
  signed("GET /api/v1/creator/comments", {
    id: "waitingComments",
    summary: "Comments on my dramas, with the reason when one is held",
    query: {
      state: "held (default), hidden, shown or unanswered",
      drama: "one drama",
      word: "a word in it",
      after,
    },
    ok: shape({ items: list(waiting), next: maybe("string"), read_at: text }),
  }),
  signed("PUT /api/v1/creator/comments", {
    id: "settleComments",
    summary:
      "Let up to 50 comments on my dramas through, or hide them; a text edited after read_at is not let through",
    body: {
      type: "object",
      required: ["ids", "show"],
      additionalProperties: false,
      properties: { ids: list(text), show: flag, read_at: text },
    },
    ok: shape({ changed: whole }),
    refuses: "VALIDATION_FAILED",
  }),
  signed("PUT /api/v1/creator/comments/{id}/{tool}", {
    id: "useCommentTool",
    summary: "hide, pin or heart a comment on my drama",
    ok: on,
    refuses: "MOVE_REFUSED",
  }),
  signed("DELETE /api/v1/creator/comments/{id}/{tool}", {
    id: "undoCommentTool",
    summary:
      "Undo hide, pin or heart; undoing hide also lets a held comment through, unless it was edited after read_at",
    query: { read_at: "read_at of the list the comment was read in" },
    ok: on,
    refuses: "MOVE_REFUSED or VALIDATION_FAILED",
  }),
  signed("PUT /api/v1/creator/dramas/{id}/comments", {
    id: "openComments",
    summary: "Open or close comments on my drama",
    body: shape({ open: flag }),
    ok: shape({ open: flag }),
  }),
  signed("GET /api/v1/creator/comment-rules", {
    id: "commentRules",
    summary: "What I chose for the comments on my dramas",
    ok: level,
  }),
  signed("PUT /api/v1/creator/comment-level", {
    id: "chooseCommentLevel",
    summary: "How strict the filter is from the next comment on",
    body: level,
    ok: level,
    refuses: "VALIDATION_FAILED",
  }),
  signed("GET /api/v1/creator/words", {
    id: "myWords",
    summary: "The words I hold comments for",
    ok: words,
  }),
  signed("PUT /api/v1/creator/words", {
    id: "replaceWords",
    summary: "Replace my word list, up to 1,000 words",
    body: words,
    ok: words,
    refuses: "VALIDATION_FAILED",
  }),
];
