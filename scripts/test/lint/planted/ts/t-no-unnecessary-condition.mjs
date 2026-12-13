// @ts-check
/**
 * @param {{ name: string }} u
 * @returns {number}
 */
export function nameLength(u) {
  return u.name?.length ?? 0;
}
