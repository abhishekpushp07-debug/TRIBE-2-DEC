// Uploads of episodes, trailers and covers (VD-201 to VD-205).
import type { Controllers } from "../shared";
import { OPERATIONS as doors } from "./contract";
import { UploadsController } from "./controller";
import { fileOperations, FilesController } from "./files";

export const OPERATIONS = [...doors, ...fileOperations];
export const CONTROLLERS: Controllers = [UploadsController, FilesController];
