// The contract of what a creator sees and chooses for the end of a drama (VD-609).
import { Shown } from "../catalogue/contract-public";
import { int, list, object, operation, orNull, str } from "../catalogue/operation";

export const END_CARD = [
  operation("get", "/api/v1/studio/dramas/{id}/next", {
    id: "listNextDramas",
    summary:
      "The channel's dramas that can follow this one, newest first, 30 to a page. The choice is saved with editDrama under this revision",
    after: str,
    ok: object({
      next_drama_id: orNull(str),
      revision: int,
      dramas: list(object({ id: str, title: str, rating: str, cover: orNull(Shown) })),
      next: orNull(str),
    }),
    refuses: ["NOT_FOUND"],
  }),
];
