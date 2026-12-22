// My list: its controllers and its contract (VD-512). Playlists have a file of their own.
import type { Controllers, Operation } from "../shared";
import { ClearController } from "./clear";
import { flag, maybe, oneOf, page, shape, signed, whole } from "./contract";
import { ListController } from "./lists";
import { CARD, PLAYLIST_CONTROLLERS, PLAYLIST_OPERATIONS, after, on } from "./playlist-routes";

export const LIST_CONTROLLERS: Controllers = [
  ListController,
  ClearController,
  ...PLAYLIST_CONTROLLERS,
];

export const LIST_OPERATIONS: readonly Operation[] = [
  signed("GET /api/v1/me/list", {
    id: "myList",
    summary:
      "My saved dramas in my own order, by when they were added or by when they were last watched; new: an episode came out since the drama was last opened",
    query: { ...after, sort: "own, added or watched; own when left out" },
    ok: page(shape({ ...CARD, new: flag })),
  }),
  signed("PUT /api/v1/me/list/{id}/place", {
    id: "placeInMyList",
    summary: "Move a saved drama behind another one, or on top with null",
    body: shape({ after: maybe("string") }),
    ok: on,
  }),
  signed("PUT /api/v1/me/list/{id}/opened", {
    id: "openedFromMyList",
    summary: "A saved drama was opened: its New mark goes on every phone",
    ok: on,
  }),
  signed("POST /api/v1/me/list/clear", {
    id: "clearMyList",
    summary:
      "Take out every finished drama, or every one that went away; undo is how many come back",
    body: shape({ what: oneOf("finished", "gone") }),
    ok: shape({ undo: whole }),
  }),
  signed("POST /api/v1/me/list/undo", {
    id: "undoMyList",
    summary: "Bring back what the last clearing took out, to its old places; for 30 seconds",
    ok: shape({ back: whole }),
  }),
  ...PLAYLIST_OPERATIONS,
];
