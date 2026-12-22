// Likes, follows, lists, comments and alerts (VD-508 to VD-524).
import type { Controllers, Operation } from "../shared";
import { COMMENT_CONTROLLERS, COMMENT_OPERATIONS } from "./comment-routes";
import { MARK_CONTROLLERS, MARK_OPERATIONS } from "./mark-routes";

export const CONTROLLERS: Controllers = [...MARK_CONTROLLERS, ...COMMENT_CONTROLLERS];
export const OPERATIONS: readonly Operation[] = [...MARK_OPERATIONS, ...COMMENT_OPERATIONS];
