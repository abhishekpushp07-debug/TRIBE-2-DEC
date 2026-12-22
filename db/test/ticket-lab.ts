// Many viewers at once behind chosen addresses, and an API process whose clock runs ahead of the database's.

export const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
/** `work` on each of them, fifty at a time and in their order. */
export async function fiftyAtOnce<T>(
  all: readonly T[],
  work: (one: T, i: number) => Promise<unknown>,
): Promise<void> {
  for (let i = 0; i < all.length; i += 50)
    await Promise.all(all.slice(i, i + 50).map((one, j) => work(one, i + j)));
}

/** An API process that takes a caller's address from the proxy in front of it, and thousands of calls from one address. */
export const CROWD = { RATE_LIMIT_IP_PER_MIN: "1000000", TRUST_PROXY_HOPS: "1" };
/** An address of the range that is kept for examples. */
export const address = (last: number): string => [203, 0, 113, last].join(".");

/** What an API process is started with when its clock is to stand `by` ms ahead. */
export function ahead(by: number): { NODE_OPTIONS: string } {
  const code = `const Real = Date;
    globalThis.Date = class extends Real {
      constructor(...at) { if (at.length > 0) super(...at); else super(Real.now() + ${by}); }
      static now() { return Real.now() + ${by}; }
    };`;
  return { NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(code)}` };
}
