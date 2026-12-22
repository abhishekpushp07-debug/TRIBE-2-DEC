// Feed, search and shelves (VD phase 4).
import { ChoicesController, HidesController } from "./choices";
import { ContinueController } from "./continue";
import { OPERATIONS as SHELVES } from "./contract-shelves";
import { FeedController } from "./feed";
import { HomeController } from "./home";
import { MyFeedController } from "./me-feed";
import { CONTROLLERS as SEARCH, OPERATIONS as SEARCHES } from "./search-parts";
import { CONTROLLERS as STAFF, OPERATIONS as DESK } from "./staff-contract";

export const CONTROLLERS = [
  FeedController,
  HomeController,
  MyFeedController,
  ContinueController,
  HidesController,
  ChoicesController,
  ...STAFF,
  ...SEARCH,
];
export const OPERATIONS = [...SHELVES, ...SEARCHES, ...DESK];
