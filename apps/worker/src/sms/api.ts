// VD-122: the one way a text message leaves. OA-09 chooses the suppliers; one that wants another form of request gets it here.
import { type Clock, isLoopback } from "@tribe/policy";

export interface Message {
  /** The same for every attempt, so a supplier can be asked whether it has this message. */
  id: string;
  kind: "code" | "number_changed";
  to: string;
  code?: string;
}
export interface Sender {
  /** Settles when a supplier has the message. An error is retried; its text is never kept. */
  send(message: Message, signal?: AbortSignal): Promise<void>;
  /** Has a supplier taken the message with this id? Without it a second attempt sends again. */
  has?(id: string, signal?: AbortSignal): Promise<boolean>;
}
interface Supplier {
  readonly url: string;
  readonly key: string;
  restsUntil: number;
}
interface Settings {
  readonly SMS_PROVIDER: string;
  readonly SMS_URL: string;
  readonly SMS_API_KEY: string;
}
interface Around {
  /** The database is on this machine, so nobody is waiting for a real code. */
  readonly loopback: boolean;
  readonly clock: Clock;
  readonly log: (msg: string, fields: Record<string, unknown>) => void;
}

const TURN_MS = 5_000; // The outbox gives one attempt 10 s: the next supplier has the message within them.
const QUESTION_MS = 1_000;
const REST_MS = 60_000;
const within = (ms: number, signal?: AbortSignal): AbortSignal =>
  AbortSignal.any([AbortSignal.timeout(ms), ...(signal === undefined ? [] : [signal])]);

/** True, or false when the supplier says no to this one request. An error when it is down: no answer in time, or a 5xx. */
async function call(supplier: Supplier, path: string, init: RequestInit): Promise<boolean> {
  const headers = {
    authorization: `Bearer ${supplier.key}`,
    "content-type": "application/json",
  };
  // Never to another address than the one that was set: the request holds a number and its code.
  const reply = await fetch(supplier.url + path, { ...init, headers, redirect: "error" });
  await reply.arrayBuffer();
  if (reply.status >= 500) throw new Error("SMS_DOWN");
  return reply.ok;
}
/** Has it this message? One that does not answer cannot say so, and the person still needs the code. */
async function holds(supplier: Supplier, id: string, signal?: AbortSignal): Promise<boolean> {
  const init = { signal: within(QUESTION_MS, signal) };
  const [answer] = await Promise.allSettled([
    call(supplier, `/status/${encodeURIComponent(id)}`, init),
  ]);
  return answer.status === "fulfilled" && answer.value;
}

/** The first supplier has every message. One that is down rests for a minute, and the next one takes over at once. */
function inTurn(suppliers: readonly Supplier[], { clock, log }: Around): Sender {
  async function takes(supplier: Supplier, message: Message, signal?: AbortSignal) {
    const { id: op_key, ...text } = message;
    const body = JSON.stringify({ op_key, ...text });
    try {
      return await call(supplier, "", { method: "POST", body, signal: within(TURN_MS, signal) });
    } catch {
      supplier.restsUntil = clock.now().getTime() + REST_MS;
      log("sms_supplier_down", { supplier: suppliers.indexOf(supplier) + 1 });
      return holds(supplier, message.id, signal); // perhaps only its answer was lost
    }
  }
  return {
    async send(message, signal) {
      const now = clock.now().getTime();
      const ready = suppliers.filter((one) => one.restsUntil <= now);
      for (const supplier of ready.length === 0 ? suppliers : ready) {
        if (await takes(supplier, message, signal)) return;
        signal?.throwIfAborted();
      }
      throw new Error("SMS_FAILED");
    },
    async has(id, signal) {
      const answers = await Promise.all(suppliers.map((one) => holds(one, id, signal)));
      return answers.includes(true);
    },
  };
}
function suppliersOf({ SMS_URL, SMS_API_KEY }: Settings): Supplier[] {
  const [urls, keys] = [SMS_URL.split(","), SMS_API_KEY.split(",")];
  const isSafe = (text: string) => {
    const url = URL.parse(text);
    return url !== null && (url.protocol === "https:" || isLoopback(url.hostname));
  };
  if (!urls.every(isSafe)) throw new Error("Invalid SMS_URL");
  if (keys.length !== urls.length || keys.includes("")) throw new Error("Invalid SMS_API_KEY");
  return urls.map((url, i) => ({ url, key: keys[i] ?? "", restsUntil: 0 }));
}

/** "test" accepts every message and sends none, so only a machine of its own may have it (ruling 60). */
export function smsSender(settings: Settings, around: Around): Sender {
  if (settings.SMS_PROVIDER === "http") return inTurn(suppliersOf(settings), around);
  if (settings.SMS_PROVIDER === "test" && around.loopback) return { send: () => Promise.resolve() };
  if (settings.SMS_PROVIDER !== "") throw new Error("Invalid SMS_PROVIDER");
  return { send: () => Promise.reject(new Error("SMS_PROVIDER is not set")) };
}
