// VD-122: the one way a text message leaves. A supplier is one more Sender; OA-09 chooses it.
export interface Message {
  /** The same for every attempt, so a supplier that already took this message can drop the second one. */
  id: string;
  kind: "code" | "number_changed";
  to: string;
  code?: string;
}
export interface Sender {
  /** Settles when the supplier has the message. An error is retried; its text is never kept. */
  send(message: Message): Promise<void>;
}

/** "test" accepts every message and sends none. Without a provider no code is marked as sent. */
export function smsSender(provider: string): Sender {
  if (provider === "test") return { send: () => Promise.resolve() };
  return { send: () => Promise.reject(new Error("SMS_PROVIDER is not set")) };
}
