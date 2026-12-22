// My list and playlists: their controllers and their contract (VD-512, VD-513).
import { GONE_REASONS } from "@tribe/policy";
import type { Controllers, Operation } from "../shared";
import { flag, list, maybe, oneOf, open, page, shape, signed, text, whole } from "./contract";
import { ListController } from "./lists";
import { PlaylistItemsController } from "./playlist-items";
import { PlaylistsController } from "./playlists";
import { PublicPlaylistsController } from "./public-playlists";

export const LIST_CONTROLLERS: Controllers = [
  ListController,
  PlaylistsController,
  PlaylistItemsController,
  PublicPlaylistsController,
];

const on = shape({ on: flag });
const card = shape({
  drama_id: text,
  gone: { type: ["string", "null"], enum: [...Object.keys(GONE_REASONS), null] },
  title: maybe("string"),
  language: maybe("string"),
  ai_made: maybe("boolean"),
  completed: maybe("boolean"),
  channel_id: maybe("string"),
  channel: maybe("string"),
});
const after = { after: "next of the last page" };
const place = shape({ after: maybe("string") });
const playlist = { title: text, visibility: oneOf("public", "unlisted", "private") };

export const LIST_OPERATIONS: readonly Operation[] = [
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
    refuses: "LIST_LIMIT, TEXT_REFUSED or VALIDATION_FAILED",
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
