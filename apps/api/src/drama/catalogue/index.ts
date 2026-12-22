// Channels, handles, dramas, episodes, grants and their public pages (VD-104 to VD-120).
import type { Controllers } from "../shared";
import { ChannelController } from "./channel";
import { PublicController } from "./public";

export const CONTROLLERS: Controllers = [ChannelController, PublicController];
export { OPERATIONS } from "./contract";
