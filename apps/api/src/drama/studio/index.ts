// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { SELL_OPERATIONS } from "./contract";
import { OrderController } from "./order";
import { PlanController } from "./plan";

export const CONTROLLERS: Controllers = [PlanController, OrderController];
export const OPERATIONS: readonly Operation[] = [...SELL_OPERATIONS];
