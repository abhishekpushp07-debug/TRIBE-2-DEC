// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { ticketOperations } from "./ticket-contract";
import { TicketDeskController } from "./ticket-desk";
import { TicketsController } from "./tickets";

export const CONTROLLERS: Controllers = [TicketsController, TicketDeskController];
export const OPERATIONS: readonly Operation[] = [...ticketOperations];
