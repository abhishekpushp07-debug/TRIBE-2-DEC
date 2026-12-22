// What the people on duty use to run the platform.
import type { Controllers, Operation } from "../shared";
import { LiveController, liveOperations } from "./live";

export const CONTROLLERS: Controllers = [LiveController];
export const OPERATIONS: readonly Operation[] = [...liveOperations];
