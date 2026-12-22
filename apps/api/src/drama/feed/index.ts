// Feed, search and shelves (VD phase 4).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as FEED } from "./contract";
import { FeedController } from "./feed";
import { SearchController } from "./search";
import { SEARCH_OPERATIONS } from "./search-contract";
import { NamesController } from "./search-names";

export const CONTROLLERS: Controllers = [FeedController, SearchController, NamesController];
export const OPERATIONS: readonly Operation[] = [...FEED, ...SEARCH_OPERATIONS];
