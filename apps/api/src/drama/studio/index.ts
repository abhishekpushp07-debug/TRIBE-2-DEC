// Creator studio, numbers and selling (VD phase 6).
import type { Controllers } from "../shared";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";

export const CONTROLLERS: Controllers = [StudioHomeController, StudioFindController];
export { OPERATIONS } from "./contract";
