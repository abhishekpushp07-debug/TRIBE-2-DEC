// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { WALK_PAGES } from "./contract-walk";
import { WalkController } from "./walk";

export const CONTROLLERS: Controllers = [WalkController];
export const OPERATIONS: readonly Operation[] = [...WALK_PAGES];
