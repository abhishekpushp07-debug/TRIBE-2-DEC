// Likes, follows, my list and playlists: their controllers and their contract (VD-508 to VD-513).
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { CountsController } from "./counts";
import { ListController } from "./lists";
import { MarksController } from "./marks";
import { PlaylistItemsController } from "./playlist-items";
import { PlaylistsController } from "./playlists";
import { PublicPlaylistsController } from "./public-playlists";

export const MARK_CONTROLLERS: Controllers = [
  MarksController,
  CountsController,
  ListController,
  PlaylistsController,
  PlaylistItemsController,
  PublicPlaylistsController,
];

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
const card = shape({
  drama_id: text,
  gone: flag,
  title: maybe("string"),
  language: maybe("string"),
  completed: maybe("boolean"),
  channel_id: maybe("string"),
  channel: maybe("string"),
});
const after = { after: "next of the last page" };
const place = shape({ after: maybe("string") });
const playlist = { title: text, visibility: oneOf("public", "unlisted", "private") };

export const MARK_OPERATIONS: readonly Operation[] = [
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
    query: after,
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
  signed("GET /api/v1/me/list", {
    id: "myList",
    summary: "My saved dramas in my order",
    query: after,
    ok: page(card),
  }),
  signed("PUT /api/v1/me/list/{id}/place", {
    id: "placeInMyList",
    summary: "Move a saved drama behind another one, or on top with null",
    body: place,
    ok: on,
  }),
  signed("GET /api/v1/me/playlists", {
    id: "myPlaylists",
    summary: "My playlists, newest first",
    ok: shape({ items: list(shape({ id: text, ...playlist, code: text, size: whole })) }),
  }),
  signed("PUT /api/v1/me/playlists/{id}", {
    id: "savePlaylist",
    summary: "Make or change a playlist under an id the phone made",
    body: shape(playlist),
    ok: shape({ id: text, ...playlist, code: text }),
    refuses: "LIST_LIMIT or VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/me/playlists/{id}", {
    id: "removePlaylist",
    summary: "Delete a playlist, not its dramas",
    ok: on,
  }),
  signed("GET /api/v1/me/playlists/{id}/items", {
    id: "playlistItems",
    summary: "The dramas in my playlist",
    query: after,
    ok: page(card),
  }),
  signed("PUT /api/v1/me/playlists/{id}/items/{drama}", {
    id: "putPlaylistItem",
    summary: "Add a drama at the end, or place it",
    body: { ...place, required: [] },
    ok: on,
    refuses: "LIST_LIMIT",
  }),
  signed("DELETE /api/v1/me/playlists/{id}/items/{drama}", {
    id: "removePlaylistItem",
    summary: "Take a drama out of my playlist",
    ok: on,
  }),
  open("GET /api/v1/public/playlists/{code}", {
    id: "publicPlaylist",
    summary: "A public or unlisted playlist by its code",
    query: after,
    ok: shape({ title: text, items: list(card), next: maybe("string") }),
  }),
  open("GET /api/v1/public/channels/{id}/playlists", {
    id: "channelPlaylists",
    summary: "The public playlists of a channel's owner",
    ok: shape({ items: list(shape({ title: text, code: text })) }),
  }),
];
