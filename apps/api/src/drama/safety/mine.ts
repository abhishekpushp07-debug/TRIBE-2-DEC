// What a person finds about themselves: notices, the rules they accepted, what they allow, the way
// out and their data.
import type { Controllers, Operation } from "../shared";
import { AccountController, accountOperations } from "./account";
import { ConsentsController, consentOperations } from "./consents";
import { ExportFileController } from "./export-file";
import { noticeOperations } from "./notice-contract";
import { NoticesController } from "./notices";
import { RulesController } from "./rules";
import { rulesOperations } from "./rules-contract";

export const MINE: Controllers = [
  NoticesController,
  RulesController,
  ConsentsController,
  AccountController,
  ExportFileController,
];
export const mineOperations: readonly Operation[] = [
  ...noticeOperations,
  ...rulesOperations,
  ...consentOperations,
  ...accountOperations,
];
