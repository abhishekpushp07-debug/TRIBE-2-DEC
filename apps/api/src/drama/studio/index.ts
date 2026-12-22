// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { END_CARD } from "./contract-end";
import { NextDramaController } from "./next-drama";

export const CONTROLLERS: Controllers = [NextDramaController];
export const OPERATIONS: readonly Operation[] = [...END_CARD];
