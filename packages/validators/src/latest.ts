// P005 G (REQ-1406): "latest request wins" for screens. begin(context) returns a ticket; a response is accepted only if
// its ticket is still the newest one, so a reply that arrives after the user switched screen or filter is dropped.
export type Ticket = { readonly seq: number; readonly context: string };
export function createLatestGate(): { begin(context: string): Ticket; accept(t: Ticket): boolean } {
  let seq = 0; let current: Ticket | null = null;
  return {
    begin(context) { current = Object.freeze({ seq: ++seq, context }); return current; },
    accept(t) { return current !== null && t.seq === current.seq && t.context === current.context; },
  };
}

/** P005 G (REQ-1406, V3 p011): account-scoped results. A response carries the ticket it was sent with; the reducer and the
 *  persisted cache both refuse it unless it belongs to the signed-in account and is that account's newest ticket. */
export type AccountState<T = unknown> = { readonly account: string; readonly seq: number; readonly data: T | null };
export type Scoped<T = unknown> = { readonly ticket: { readonly account: string; readonly seq: number }; readonly data: T };
let accountSeq = 0;
export const startAccount = <T = unknown>(account: string): AccountState<T> => ({ account, seq: ++accountSeq, data: null });
export const ticketFor = (s: AccountState): Scoped["ticket"] => ({ account: s.account, seq: s.seq });
const current = (s: AccountState, r: Scoped) => r.ticket.account === s.account && r.ticket.seq === s.seq;
export function reduceResponse<T>(s: AccountState<T>, r: Scoped<T>): AccountState<T> { return current(s, r) ? { ...s, data: r.data } : s; }
export function persistResponse<T>(cache: Map<string, unknown>, s: AccountState<T>, r: Scoped<T>): boolean {
  if (!current(s, r)) return false;
  cache.set(s.account, r.data); return true;
}
