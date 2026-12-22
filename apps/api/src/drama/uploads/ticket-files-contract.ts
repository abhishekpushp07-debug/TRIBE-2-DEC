// The contract of the files beside a question (VD-624.07).
import { TicketFileInput } from "@tribe/validators";
import { obj, operation, text } from "../safety/kit";
import type { Operation } from "../shared";

const GRANT = obj({
  id: text,
  url: text,
  headers: { type: "object", additionalProperties: text },
});
export const SEEN = obj({ url: text, type: text });
const STATE = { type: "string", enum: ["checking", "ready", "refused"] };

export const ticketFileOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/me/studio/tickets/{id}/files",
    id: "startTicketFile",
    summary:
      "An address for one picture or clip of at most 20 MB, for these exact bytes; five to a question",
    input: TicketFileInput,
    status: 201,
    output: GRANT,
    refuses: [
      "VALIDATION_FAILED",
      "NOT_FOUND",
      "LIST_LIMIT",
      "MOVE_REFUSED",
      "UPLOAD_TOO_LARGE",
      "STORE_UNAVAILABLE",
    ],
  }),
  operation({
    route: "post /api/v1/me/studio/tickets/{id}/files/{file}/finish",
    id: "finishTicketFile",
    summary: "The file has been sent: it is looked at next, and drawn again without its place",
    output: obj({ id: text, state: STATE }),
    refuses: ["NOT_FOUND", "UPLOAD_INCOMPLETE", "STORE_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/me/studio/tickets/{id}/files/{file}",
    id: "getMyTicketFile",
    summary: "An address that shows the file for a minute",
    output: SEEN,
    refuses: ["NOT_FOUND", "STORE_UNAVAILABLE"],
  }),
];
