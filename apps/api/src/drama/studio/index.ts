// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as PAGE_OPERATIONS, SELL_OPERATIONS } from "./contract";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { OrderController } from "./order";
import { PlanController } from "./plan";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  PlanController,
  OrderController,
];
export const OPERATIONS: readonly Operation[] = [...PAGE_OPERATIONS, ...SELL_OPERATIONS];
