// @ts-check
/**
 * @param {string} text
 * @returns {number}
 */
export function port(text) {
  const data = JSON.parse(text);
  return data.server.port;
}
