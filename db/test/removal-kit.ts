// What the tests of holds and removals share: a case from its claim to its decision, and the end of one reason.
import type { Call } from "./safety-kit.ts";

interface Who {
  token: string;
}
interface Decision {
  decision?: string;
  strike?: boolean;
  only?: object;
}
/** One member of staff takes the case and decides it; answers with the decision's answer. */
export async function decide(
  call: Call,
  [staff, id]: [Who, unknown],
  what: Decision = {},
): ReturnType<Call> {
  const at = `POST /staff/cases/${String(id)}`;
  await call(`${at}/claim`, { version: 1 }, staff);
  return call(`${at}/decide`, { version: 2, decision: "remove", ...what }, staff);
}
export const lift = (call: Call, [senior, id]: [Who, unknown], why = "MISTAKE"): ReturnType<Call> =>
  call(`POST /staff/restrictions/${String(id)}/lift`, { why }, senior);
