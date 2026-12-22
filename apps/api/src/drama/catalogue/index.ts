// Channels, handles, dramas, episodes, grants and their public pages (VD-104 to VD-120).
import type { Controllers } from "../shared";
import { AccessController } from "./access";
import { ChannelController } from "./channel";
import { DramaController } from "./drama";
import { EpisodeController } from "./episodes";
import { MoveController } from "./moves";
import { GrownController, PublicController } from "./public";

// Moves before episodes: "episodes/release" is a route of its own, not an episode's id.
export const CONTROLLERS: Controllers = [
  AccessController,
  ChannelController,
  DramaController,
  MoveController,
  EpisodeController,
  PublicController,
  GrownController,
];
export { OPERATIONS } from "./contract";
