// Feed, search and shelves (VD phase 4).
import { OPERATIONS as SHELVES } from "./contract-shelves";
import { FeedController } from "./feed";
import { HomeController } from "./home";
import { CONTROLLERS as OWN } from "./own-parts";
import { CONTROLLERS as SEARCH, OPERATIONS as SEARCHES } from "./search-parts";
import { StaffPicksController } from "./staff-picks";

export const CONTROLLERS = [
  FeedController,
  HomeController,
  ...OWN,
  StaffPicksController,
  ...SEARCH,
];
export const OPERATIONS = [...SHELVES, ...SEARCHES];
