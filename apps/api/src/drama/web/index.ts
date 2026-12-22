// The web pages behind a share link, and what a browser and a TV need to play (VD-322). They are pages, not calls: the contract, from
// which the clients of the apps are made, does not name them.
import type { Controllers } from "../shared";
import { WebController } from "./routes";

export const CONTROLLERS: Controllers = [WebController];
