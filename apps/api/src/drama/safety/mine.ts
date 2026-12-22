// What a person finds about themselves: notices, the rules they accepted, what they allow.
import type { Controllers, Operation } from "../shared";
import { ConsentsController, consentOperations } from "./consents";
import { NoticesController, noticeOperations } from "./notices";
import { RulesController, rulesOperations } from "./rules";

export const MINE: Controllers = [NoticesController, RulesController, ConsentsController];
export const mineOperations: readonly Operation[] = [
  ...noticeOperations,
  ...rulesOperations,
  ...consentOperations,
];
