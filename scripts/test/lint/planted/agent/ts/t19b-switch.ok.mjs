// @ts-check
/** @typedef {{ kind: "ok"; value: number } | { kind: "err"; reason: string }} Result */
/** @param {Result} r @returns {string} */
export function show(r) {
  switch (r.kind) {
    case "ok":
      return String(r.value);
    case "err":
      return r.reason;
  }
}
