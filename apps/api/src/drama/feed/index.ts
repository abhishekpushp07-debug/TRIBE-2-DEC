// Feed, search and shelves (VD phase 4).
import type { Controllers } from "../shared";
import { ChoicesController, HidesController } from "./choices";
import { ContinueController } from "./continue";
import { FeedController } from "./feed";
import { HomeController } from "./home";
import { MyFeedController } from "./me-feed";
import { StaffPicksController } from "./staff-picks";

export const CONTROLLERS: Controllers = [
  FeedController,
  HomeController,
  MyFeedController,
  ContinueController,
  HidesController,
  ChoicesController,
  StaffPicksController,
];
export { OPERATIONS } from "./contract-shelves";
