// The contract of the Studio's bulk commands: a set of files, a hundred episodes, fifty dramas, and the way back.
import { DramasSave, EpisodeSetInput, EpisodesSave } from "@tribe/validators";
import { Drama } from "../catalogue/contract";
import { Episode } from "../catalogue/contract-episodes";
import { int, list, object, operation, orNull, str, time } from "../catalogue/operation";

const Undo = {
  ...object({ id: str, until: time }),
  type: ["object", "null"],
  description: "The way back; null once it was taken or another save of this kind came after it",
};
const Stayed = {
  ...object({ id: str, title: str }),
  properties: { id: str, title: str, number: { ...int, description: "Of an episode" } },
};
const EDITS = ["NOT_FOUND", "FORBIDDEN", "REMOVED_BY_PLATFORM", "CHANNEL_SUSPENDED"] as const;

export const BULK = [
  operation("post", "/api/v1/dramas/{id}/set", {
    id: "makeSet",
    summary: "Make a draft of each of 1 to 100 films; SET_QUESTIONS lists the numbers to ask about",
    body: EpisodeSetInput,
    status: "201",
    ok: object({
      files: list(object({ name: str, number: orNull(int), episode_id: orNull(str) })),
      episodes: list(Episode),
    }),
    refuses: [...EDITS, "SET_QUESTIONS", "MOVE_REFUSED"],
  }),
  operation("post", "/api/v1/dramas/{id}/episodes/save", {
    id: "saveEpisodes",
    summary: "Change title, season, synopsis or language of 1 to 100 episodes, all or none",
    body: EpisodesSave,
    ok: object({ episodes: list(Episode), undo: Undo }),
    refuses: [...EDITS, "REVISION_CHANGED"],
  }),
  operation("post", "/api/v1/dramas/save", {
    id: "saveDramas",
    summary: "Give 2 to 50 dramas one genre, comment mode or next drama, or hide them, all or none",
    body: DramasSave,
    ok: object({ dramas: list(Drama), undo: Undo }),
    refuses: [...EDITS, "MOVE_REFUSED"],
  }),
  operation("post", "/api/v1/me/studio/edits/{id}/undo", {
    id: "undoEdit",
    summary:
      "Take the last bulk edit back within 10 minutes; what was changed since stays and is named",
    ok: object({ returned: int, changed: list(Stayed) }),
    refuses: [...EDITS, "UNDO_ENDED"],
  }),
];
