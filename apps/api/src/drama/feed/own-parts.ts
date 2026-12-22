// What the feed keeps and makes for one person: his order, his row, what is new in what he follows, his hides and his choices.
import { ChoicesController, HidesController } from "./choices";
import { ContinueController } from "./continue";
import { FollowingSeenController } from "./following-seen";
import { MyFeedController } from "./me-feed";

export const CONTROLLERS = [
  MyFeedController,
  ContinueController,
  FollowingSeenController,
  HidesController,
  ChoicesController,
];
