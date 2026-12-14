// @ts-check
/** @typedef {{ isLoading: boolean, error: string | null }} State */
/** @param {string} text @returns {unknown} */
export function parse(text) {
  return JSON.parse(text);
}
/** @param {string} status @param {boolean} verbose @returns {string} */
export function render(status, verbose) {
  if (verbose) {
    return `${status}!`;
  } else {
    return status;
  }
}
/** @param {State} s @returns {string} */
export function show(s) {
  return s.isLoading ? "..." : s.error ?? "ok";
}
export default show;
