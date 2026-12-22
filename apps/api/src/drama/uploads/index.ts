// Uploads of episodes, trailers and covers (VD-201 to VD-205).
import type { Controllers } from "../shared";
import { UploadsController } from "./controller";

export { OPERATIONS } from "./contract";
export const CONTROLLERS: Controllers = [UploadsController];
