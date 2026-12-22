// Creator studio, numbers and selling (VD phase 6).
import type { Controllers, Operation } from "../shared";
import { OPERATIONS as homeOperations } from "./contract";
import { StudioFindController } from "./find";
import { StudioHomeController } from "./home";
import { ticketOperations } from "./ticket-contract";
import { TicketDeskController } from "./ticket-desk";
import { TicketsController } from "./tickets";

export const CONTROLLERS: Controllers = [
  StudioHomeController,
  StudioFindController,
  TicketsController,
  TicketDeskController,
];
export const OPERATIONS: readonly Operation[] = [...homeOperations, ...ticketOperations];
