// Uploads of episodes, trailers and covers (VD-201 to VD-205), and of files beside a question (VD-624.07).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as uploads } from "./contract";
import { UploadsController } from "./controller";
import { TicketFilesController } from "./ticket-files";
import { ticketFileOperations } from "./ticket-files-contract";

export const CONTROLLERS: Controllers = [UploadsController, TicketFilesController];
export const OPERATIONS: readonly Operation[] = [...uploads, ...ticketFileOperations];
