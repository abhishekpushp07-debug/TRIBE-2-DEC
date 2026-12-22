// Uploads of episodes, trailers and covers (VD-201 to VD-205).
import type { Controllers } from "../shared";
import { FILE_OPERATIONS, OPERATIONS as DOORS } from "./contract";
import { UploadsController } from "./controller";
import { FilesController } from "./files";

export const OPERATIONS = [...DOORS, ...FILE_OPERATIONS];
export const CONTROLLERS: Controllers = [UploadsController, FilesController];
