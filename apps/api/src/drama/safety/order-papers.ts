// The contract of the two doors for an order (./orders).
import { OrderInput, PaperInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { obj, operation, text } from "./kit";

const missing = {
  type: "array",
  items: { type: "string", enum: ["number", "officer", "law", "links", "papers"] },
};
const GRANT = obj({ url: text, headers: { type: "object", additionalProperties: text } });
export const orderOperations: readonly Operation[] = [
  operation({
    route: "post /api/v1/staff/orders",
    id: "enterOrder",
    summary: "Staff: an order of a court or officer; 3 hours from its arrival, missing parts named",
    input: OrderInput,
    status: 201,
    output: obj({ caseId: text, missing }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/staff/orders/{id}/papers",
    id: "addPaper",
    summary: "Staff: a paper of the order: where to send it, or entered once the store has it",
    input: PaperInput,
    output: obj({ missing, upload: { oneOf: [GRANT, { type: "null" }] } }),
    refuses: ["VALIDATION_FAILED", "FORBIDDEN", "NOT_FOUND", "MOVE_REFUSED", "STORE_UNAVAILABLE"],
  }),
];
