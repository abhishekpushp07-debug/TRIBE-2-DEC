// Feed, search and shelves (VD phase 4).
import type { Controllers, Operation } from "../shared";
import { ChoicesController } from "./choices";
import { ContinueController } from "./continue";
import { OPERATIONS as SHARED } from "./contract";
import { OWN } from "./contract-own";
import { FeedController } from "./feed";
import { HidesController } from "./hides";
import { MyFeedController } from "./me-feed";

export const CONTROLLERS: Controllers = [
  FeedController,
  MyFeedController,
  ContinueController,
  HidesController,
  ChoicesController,
];
export const OPERATIONS: readonly Operation[] = [...SHARED, ...OWN];
