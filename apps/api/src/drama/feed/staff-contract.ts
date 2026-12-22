// What staff do in the feed's folder, for its index.
import { WordOutInput } from "@tribe/validators";
import { obj, operation, text } from "../safety/kit";
import type { Controllers, Operation } from "../shared";
import { StaffPicksController } from "./staff-picks";
import { StaffWordsController } from "./staff-words";

export const CONTROLLERS: Controllers = [StaffPicksController, StaffWordsController];
export const OPERATIONS: readonly Operation[] = [
  operation({
    route: "post /api/v1/staff/words-out",
    id: "takeOutWord",
    summary:
      "Reviewers and seniors: a word leaves suggestions and trending words in every spelling",
    input: WordOutInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN"],
  }),
];
