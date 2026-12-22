// What the social endpoints share about requests and the database's refusals.
import { isId } from "../shared";

/** "a,b,c" as 1 to `max` ids, or null when it is anything else. */
export function idList(value: unknown, max: number): string[] | null {
  if (typeof value !== "string") return null;
  const ids = value.split(",");
  return ids.length <= max && ids.every(isId) ? ids : null;
}

/** The state PostgreSQL gave an error, or an empty text. */
export function sqlState(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) return "";
  return String(error.code);
}
/** Row security refused the write: the caller cannot see the target, so the answer is NOT_FOUND. */
export const notAllowed = (error: unknown): boolean => sqlState(error) === "42501";
