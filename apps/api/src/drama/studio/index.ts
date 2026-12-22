// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { CONTROLLERS as COMPARE, OPERATIONS as COMPARES } from "./compare-parts";
import { OPERATIONS as HOME } from "./contract";
import { WALK_PAGES } from "./contract-walk";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { WalkController } from "./walk";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  WalkController,
  ...COMPARE, //
];
export const OPERATIONS: readonly Operation[] = [
  ...HOME,
  ...WALK_PAGES,
  ...COMPARES, //
];
