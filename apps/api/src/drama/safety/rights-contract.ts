// The contract lines of claims and declarations (VD-709, VD-712).
import { ClaimInput, CounterInput, RightsInput, TicketInput } from "@tribe/validators";
import type { Operation } from "../shared";
import { obj, operation, sending, text, yes } from "./kit";

const maybe = { type: ["string", "null"] };
const TARGET = obj({
  kind: text,
  id: text,
  state: { type: "string", enum: ["open", "removed", "rejected", "withdrawn", "returned"] },
  dueAt: text,
  returnAt: maybe,
  courtOrder: yes,
  counter: maybe,
  counteredAt: maybe,
});
const RIGHTS = obj({
  picture: text,
  story: text,
  music: text,
  proof: maybe,
  realPerson: yes,
  personConsent: yes,
  declaredAt: text,
});
export const rightsOperations: readonly Operation[] = [
  sending({
    route: "post /api/v1/public/claims",
    id: "fileClaim",
    summary: "A copyright claim on a drama or on exactly these episodes; decided within 36 hours",
    input: ClaimInput,
  }),
  operation({
    route: "post /api/v1/public/claims/state",
    id: "getClaimState",
    summary: "How far a claim is, for whoever holds its number and its code",
    input: TicketInput,
    output: obj({ work: text, createdAt: text, targets: { type: "array", items: TARGET } }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  }),
  operation({
    route: "post /api/v1/public/claims/withdraw",
    id: "withdrawClaim",
    summary: "Take a claim back; what it alone held comes back at once",
    input: TicketInput,
    output: obj({ withdrawn: yes }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "MOVE_REFUSED"],
  }),
  operation({
    route: "post /api/v1/me/notices/{id}/counter",
    id: "counterClaim",
    summary: "The creator's one answer to a claim; the claimant reads the words, not the contact",
    input: CounterInput,
    status: 201,
    output: obj({ id: text }),
    refuses: ["VALIDATION_FAILED", "NOT_FOUND", "MOVE_REFUSED", "INTAKE_UNAVAILABLE"],
  }),
  operation({
    route: "get /api/v1/dramas/{id}/rights",
    id: "getDramaRights",
    summary: "What the caller declared about their own drama",
    output: RIGHTS,
    refuses: ["NOT_FOUND"],
  }),
  operation({
    route: "put /api/v1/dramas/{id}/rights",
    id: "declareDramaRights",
    summary:
      "Whose picture, story and music it is, and whether a real person made by AI has agreed; a release waits for these answers",
    input: RightsInput,
    output: RIGHTS,
    refuses: ["VALIDATION_FAILED", "NOT_FOUND"],
  }),
];
