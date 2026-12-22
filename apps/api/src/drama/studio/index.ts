// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as FIRST } from "./contract";
import { WALK_PAGES } from "./contract-walk";
import { CONTROLLERS as COMPARE, OPERATIONS as COMPARES } from "./compare-parts";
import { OPERATIONS as HOME } from "./contract";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { WalkController } from "./walk";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  WalkController,
];
export const OPERATIONS: readonly Operation[] = [...FIRST, ...WALK_PAGES];
  ...COMPARE, //
];
export const OPERATIONS: readonly Operation[] = [
  ...HOME,
  ...COMPARES, //
];
