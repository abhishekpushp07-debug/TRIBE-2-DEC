// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as HOME } from "./contract";
import { LIVE } from "./contract-live";
import { EndCardController } from "./end-card";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { LiveController } from "./live";
import { NextDramaController } from "./next-drama";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  EndCardController,
  LiveController,
  NextDramaController,
];
export const OPERATIONS: readonly Operation[] = [
  ...HOME,
  ...LIVE, //
];
