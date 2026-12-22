// Playlists: their controllers and their contract (VD-513), and the card that all lists of viewers share.
import { GONE_REASONS } from "@tribe/policy";
import { Play } from "../catalogue/contract-public";
import { object, orNull } from "../catalogue/operation";
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, paging, shape, signed, text, whole } from "./contract";
import { PlaylistItemsController } from "./playlist-items";
import { PlaylistsController } from "./playlists";
import { PublicPlaylistsController } from "./public-playlists";

export const PLAYLIST_CONTROLLERS: Controllers = [
  PlaylistsController,
  PlaylistItemsController,
  PublicPlaylistsController,
];

const Cover = object({ manifest: { type: "object" }, play: orNull(Play) });
/** A gone one has its reason, whether the reader's access is kept, and nothing of what it was. */
export const CARD = {
  item_id: text,
  drama_id: text,
  episode: orNull(object({ id: text, number: whole, title: text, free: flag })),
  gone: { type: ["string", "null"], enum: [...Object.keys(GONE_REASONS), null] },
  access_kept: flag,
  title: maybe("string"),
  language: maybe("string"),
  rating: maybe("string"),
  completed: maybe("boolean"),
  channel_id: maybe("string"),
  channel: maybe("string"),
  cover: orNull(Cover),
};
export const after = { after: "next of the last page" };
export const on = shape({ on: flag });
const changed = shape({ on: flag, revision: whole });
const words = {
  title: text,
  description: text,
  visibility: oneOf("public", "unlisted", "private"),
};
const own = { id: text, ...words, code: text, revision: whole };
const look = { size: whole, covers: list(Cover) };
const items = paging(shape(CARD));
/** The size, the pictures and the length come with the first page only. */
const sheet = (head: Parameters<typeof shape>[0]) => ({
  ...shape({ ...head, ...look, away: whole, duration_ms: whole, ...items }),
  required: Object.keys({ ...head, ...items }),
});

export const PLAYLIST_OPERATIONS: readonly Operation[] = [
  signed("GET /api/v1/me/playlists", {
    id: "myPlaylists",
    summary: "My playlists, newest first",
    ok: shape({ items: list(shape({ ...own, ...look })) }),
  }),
  signed("PUT /api/v1/me/playlists/{id}", {
    id: "savePlaylist",
    summary: "Make or change a playlist under an id the phone made",
    body: { ...shape(words), required: ["title", "visibility"] },
    ok: shape(own),
    refuses:
      "LIST_LIMIT, LIST_DAY_LIMIT, NAME_NEEDED, TEXT_REFUSED, CHANNEL_SUSPENDED or VALIDATION_FAILED",
  }),
  signed("DELETE /api/v1/me/playlists/{id}", {
    id: "removePlaylist",
    summary: "Delete a playlist, not its dramas",
    ok: on,
  }),
  signed("GET /api/v1/me/playlists/{id}/items", {
    id: "playlistItems",
    summary: "My playlist: its words, how much is in it, and its items page by page",
    query: after,
    ok: sheet({ ...words, code: text, revision: whole }),
  }),
  signed("PUT /api/v1/me/playlists/{id}/items/{item}", {
    id: "addPlaylistItem",
    summary: "Add a drama, or one episode, at the end",
    ok: changed,
    refuses: "LIST_LIMIT",
  }),
  signed("PUT /api/v1/me/playlists/{id}/items/{item}/place", {
    id: "placePlaylistItem",
    summary: "Move an item behind another one, or on top with null",
    match: true,
    body: shape({ after: maybe("string") }),
    ok: changed,
    refuses: "PRECONDITION_REQUIRED or REVISION_CHANGED",
  }),
  signed("DELETE /api/v1/me/playlists/{id}/items/{item}", {
    id: "removePlaylistItem",
    summary: "Take a drama or an episode out of my playlist",
    ok: changed,
  }),
  open("GET /api/v1/public/playlists/{code}", {
    id: "publicPlaylist",
    summary: "A public or unlisted playlist by its code; what is away is counted, not shown",
    query: after,
    ok: sheet({
      by: object({ id: text, handle: text, name: text }),
      title: text,
      description: text,
    }),
  }),
  open("GET /api/v1/public/channels/{id}/playlists", {
    id: "channelPlaylists",
    summary: "The public playlists of a channel's owner",
    ok: shape({ items: list(shape({ title: text, code: text, ...look })) }),
  }),
];
