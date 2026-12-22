// Checks for what a phone says, written by hand because the watch records are the hottest path of the API. A set of guards is
// both the check and the type: what passes needs no cast.
export type Guard<T> = (value: unknown) => value is T;
export type Guards = Readonly<Record<string, Guard<unknown>>>;
export type Said<G extends Guards> = { [K in keyof G]: G[K] extends Guard<infer T> ? T : never };

export const isFlag = (value: unknown): value is boolean => typeof value === "boolean";
const isWhole = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);
/** A whole number within the bounds, both included. Nothing is rounded or clamped to fit. */
export const upTo =
  (most: number, least = 0): Guard<number> =>
  (value): value is number =>
    isWhole(value) && value >= least && value <= most;
export const like =
  (pattern: RegExp): Guard<string> =>
  (value): value is string =>
    typeof value === "string" && pattern.test(value);
export const oneOf =
  (words: readonly string[]): Guard<string> =>
  (value): value is string =>
    typeof value === "string" && words.includes(value);
export type Items = readonly unknown[];
export const listOf =
  (most: number, least = 0): Guard<Items> =>
  (value): value is Items =>
    Array.isArray(value) && value.length >= least && value.length <= most;
export const maybe =
  <T>(guard: Guard<T>): Guard<T | null | undefined> =>
  (value): value is T | null | undefined =>
    value === undefined || value === null || guard(value);

export type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** The first field that is wrong, "shape" for something that is no record at all, or null. */
export function faultOf(value: unknown, guards: Guards): string | null {
  if (!isJson(value)) return "shape";
  return Object.keys(guards).find((name) => guards[name]?.(value[name]) === false) ?? null;
}
export const fits = <G extends Guards>(value: unknown, guards: G): value is Json & Said<G> =>
  faultOf(value, guards) === null;
