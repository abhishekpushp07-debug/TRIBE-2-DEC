// Feed, search and shelves (VD phase 4).
import { ChoicesController, HidesController } from "./choices";
import { ContinueController } from "./continue";
import { OPERATIONS as SHELVES } from "./contract-shelves";
import { FeedController } from "./feed";
import { HomeController } from "./home";
import { MyFeedController } from "./me-feed";
import { CONTROLLERS as SEARCH, OPERATIONS as SEARCHES } from "./search-parts";
import { StaffPicksController } from "./staff-picks";

export const CONTROLLERS = [
  FeedController,
  HomeController,
  MyFeedController,
  ContinueController,
  HidesController,
  ChoicesController,
  StaffPicksController,
  ...SEARCH,
];
export const OPERATIONS = [...SHELVES, ...SEARCHES];
