// Channels, handles, dramas, episodes, grants and their public pages (VD-104 to VD-120).
import type { Controllers } from "../shared";
import { AccessController } from "./access";
import { ChannelController, HandleController } from "./channel";
import { DramaController } from "./drama";
import { EpisodeController } from "./episodes";
import { MoveController } from "./moves";
import { PublicController } from "./public";

// Moves before episodes: "episodes/release" is a route of its own, not an episode's id.
export const CONTROLLERS: Controllers = [
  AccessController,
  ChannelController,
  HandleController,
  DramaController,
  MoveController,
  EpisodeController,
  PublicController,
];
export { OPERATIONS } from "./contract";
