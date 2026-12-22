// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { LIVE } from "./contract-live";
import { EndCardController } from "./end-card";
import { LiveController } from "./live";
import { NextDramaController } from "./next-drama";

export const CONTROLLERS: Controllers = [
  EndCardController,
  LiveController,
  NextDramaController, //
];
export const OPERATIONS: readonly Operation[] = [
  ...LIVE, //
];
