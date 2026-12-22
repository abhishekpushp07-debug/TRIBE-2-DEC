// Everything of the search lane that the feed folder's index hands on.
import type { Controllers, Operation } from "../shared";
import { SearchController } from "./search";
import { SEARCH_OPERATIONS } from "./search-contract";
import { NamesController } from "./search-names";
import { SearchesController } from "./searches";
import { WORD_OPERATIONS } from "./searches-contract";
import { SuggestController } from "./suggest";
import { TrendingController } from "./trending-words";

export const CONTROLLERS: Controllers = [
  SearchController,
  NamesController,
  SuggestController,
  TrendingController,
  SearchesController,
];
export const OPERATIONS: readonly Operation[] = [...SEARCH_OPERATIONS, ...WORD_OPERATIONS];
