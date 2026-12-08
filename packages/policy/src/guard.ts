// P003 R / P004 P (REQ-1218, REQ-1314): remote calls never run inside a database transaction. Both the API's
// withActor and the worker's transactions mark their scope; outbound() refuses to start inside one.
import { AsyncLocalStorage } from "node:async_hooks";
export class NetworkInTransaction extends Error { override name = "NetworkInTransaction"; }
export const txScope = new AsyncLocalStorage<{ open: boolean }>();
export function outbound<T>(name: string, fn: () => Promise<T>): Promise<T> {
  if (txScope.getStore()?.open) return Promise.reject(new NetworkInTransaction(`${name} called inside an open database transaction`));
  return fn();
}
export async function inScope<T>(fn: () => Promise<T>): Promise<T> {
  const state = { open: true };
  try { return await txScope.run(state, fn); } finally { state.open = false; }
}
