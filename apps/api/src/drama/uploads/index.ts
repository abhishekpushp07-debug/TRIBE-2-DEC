// Uploads of episodes, trailers and covers (VD-201 to VD-205), and captions (VD-217).
import type { Controllers } from "../shared";
import { CaptionsController } from "./captions";
import { CAPTION_OPERATIONS } from "./captions-contract";
import * as uploads from "./contract";
import { UploadsController } from "./controller";

export const OPERATIONS = [...uploads.OPERATIONS, ...CAPTION_OPERATIONS];
export const CONTROLLERS: Controllers = [UploadsController, CaptionsController];
