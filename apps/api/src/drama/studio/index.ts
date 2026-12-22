// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { BULK } from "./bulk-contract";
import { BulkController } from "./bulk-routes";
import { SetController } from "./set-routes";

export const CONTROLLERS: Controllers = [BulkController, SetController];
export const OPERATIONS: readonly Operation[] = [...BULK];
