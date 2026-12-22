// TEST-DOUBLE(provider=firebase-messaging, paid=yes): records what would leave, and refuses the addresses named dead.
import type { PushMessage } from "../social/sender";

export class TestSender {
  readonly sent: PushMessage[] = [];
  readonly dead = new Set<string>();
  readonly send = (messages: PushMessage[]): Promise<{ dead: string[] }> => {
    const dead = messages.filter((message) => this.dead.has(message.address));
    this.sent.push(...messages.filter((message) => !this.dead.has(message.address)));
    return Promise.resolve({ dead: dead.map((message) => message.device) });
  };
}
