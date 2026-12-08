// P006 P (REQ-1516): actions taken offline wait with the (account, generation) that authorised them. On reconnect only
// intents of the current tag resume; any other is dropped for good.
import type { Tag } from "./partition";
export function createIntentQueue<I extends object>() {
  let q: { intent: I; tag: Tag }[] = [];
  return {
    add(intent: I, tag: Tag) { q.push({ intent, tag }); },
    size: () => q.length,
    resume(cur: Tag | null): I[] { const mine = q.filter((x) => cur && x.tag.account === cur.account && x.tag.generation === cur.generation).map((x) => x.intent); q = []; return mine; },
  };
}
