// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { BULK } from "./bulk-contract";
import { BulkController } from "./bulk-routes";
import { OPERATIONS as READS } from "./contract";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { SetController } from "./set-routes";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  BulkController,
  SetController,
];
export const OPERATIONS: readonly Operation[] = [...READS, ...BULK];
