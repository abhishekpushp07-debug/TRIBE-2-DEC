// What a person finds about themselves: notices, the rules they accepted, what they allow, the way
// out and their data.
import type { Controllers, Operation } from "../shared";
import { AccountController, accountOperations } from "./account";
import { ConsentsController, consentOperations } from "./consents";
import { ExportFileController } from "./export-file";
import { NoticesController, noticeOperations } from "./notices";
import { PrivacyController } from "./privacy";
import { RulesController } from "./rules";
import { rulesOperations } from "./rules-contract";

export const MINE: Controllers = [
  NoticesController,
  RulesController,
  PrivacyController,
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
