// @ts-check
/** @typedef {{ kind: "loading" } | { kind: "failed"; error: string } | { kind: "ready"; data: string }} Screen */
/**
 * @param {Screen} s
 * @returns {string}
 */
export function render(s) {
  switch (s.kind) {
    case "loading":
      return "...";
    case "ready":
      return s.data;
  }
  return "";
}
