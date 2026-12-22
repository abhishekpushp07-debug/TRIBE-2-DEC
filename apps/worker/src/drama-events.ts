// VD-104 (plan 07): the events of the catalogue. The edge keeps no page longer than 30 s, so a page that changed needs nothing
// more; where the edge supplier can forget one address at once, that call belongs here (`remote`, see outbox.ts).
export const dramaHandlers = {
  "page.changed": { apply: (): Promise<void> => Promise.resolve() },
};
