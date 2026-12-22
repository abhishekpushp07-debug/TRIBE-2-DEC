// Feed, search and shelves (VD phase 4).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as FEED } from "./contract";
import { FeedController } from "./feed";
import { CONTROLLERS as SEARCH, OPERATIONS as SEARCH_OPERATIONS } from "./search-parts";

export const CONTROLLERS: Controllers = [FeedController, ...SEARCH];
export const OPERATIONS: readonly Operation[] = [...FEED, ...SEARCH_OPERATIONS];
