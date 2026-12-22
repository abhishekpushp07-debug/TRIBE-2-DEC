// Likes, follows, lists, comments and alerts (VD-508 to VD-524).
import type { Controllers, Operation } from "../shared";
import { ALERT_CONTROLLERS, ALERT_OPERATIONS } from "./alert-routes";
import { COMMENT_CONTROLLERS, COMMENT_OPERATIONS } from "./comment-routes";
import { LIST_CONTROLLERS, LIST_OPERATIONS } from "./list-routes";
import { MARK_CONTROLLERS, MARK_OPERATIONS } from "./mark-routes";
import { POST_CONTROLLERS, POST_OPERATIONS } from "./post-routes";

export const CONTROLLERS: Controllers = [
  ...MARK_CONTROLLERS,
  ...LIST_CONTROLLERS,
  ...COMMENT_CONTROLLERS,
  ...ALERT_CONTROLLERS,
  ...POST_CONTROLLERS,
];
export const OPERATIONS: readonly Operation[] = [
  ...MARK_OPERATIONS,
  ...LIST_OPERATIONS,
  ...COMMENT_OPERATIONS,
  ...ALERT_OPERATIONS,
  ...POST_OPERATIONS,
];
