// @ts-check
/** @typedef {{ name: string }} User */
/** @param {string} raw @returns {User} */
export function toUser(raw) {
  return /** @type {User} */ (/** @type {unknown} */ (raw));
}
