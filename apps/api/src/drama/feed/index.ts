// Feed, search and shelves (VD phase 4).
import { OPERATIONS as SHELVES } from "./contract-shelves";
import { FeedController } from "./feed";
import { HomeController } from "./home";
import { CONTROLLERS as OWN } from "./own-parts";
import { CONTROLLERS as SEARCH, OPERATIONS as SEARCHES } from "./search-parts";
import { CONTROLLERS as STAFF, OPERATIONS as DESK } from "./staff-contract";

export const CONTROLLERS = [FeedController, HomeController, ...OWN, ...STAFF, ...SEARCH];
export const OPERATIONS = [...SHELVES, ...SEARCHES, ...DESK];
