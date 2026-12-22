// Creators and staff with phones, on a clock that the test moves (VD-705, VD-706). What rings: ./safety-minutes.
import { randomBytes, randomUUID } from "node:crypto";
import { type Served, served } from "./safety-api.ts";
import { type DatabaseClock, databaseClock } from "./safety-clock.ts";
import type { Creator } from "./safety-acts.ts";
import { type Person, type Staff, owned } from "./safety-kit.ts";

export interface Rung extends Creator {
  /** Our id of the creator's phone. */
  phone: string;
}
export class Phones {
  readonly keys = randomBytes(32).toString("base64url");
  /** Whose phone it is, by our id of it. */
  readonly owners = new Map<string, string>();
  /** What the watch over the cases wrote down. */
  readonly log: string[] = [];
  #made: { served: Served; clock: DatabaseClock } | undefined;
  /** Opens the API and the database behind it. */
  async open(
    tag: string,
    env: Record<string, string> = {},
  ): Promise<{ served: Served; clock: DatabaseClock }> {
    let clock: DatabaseClock | undefined;
    const world = await served(tag, { ...env, PUSH_TOKEN_KEYS: this.keys }, async (db) => {
      clock = await databaseClock(db);
    });
    if (clock === undefined) throw new Error("the clock was not made");
    return (this.#made = { served: world, clock });
  }
  get world(): { served: Served; clock: DatabaseClock } {
    if (this.#made === undefined) throw new Error("open first");
    return this.#made;
  }
  /** One phone in India, signed in for a month; our id of it. */
  async #phone({ id, token }: Person): Promise<string> {
    const { db, call } = this.world.served;
    const month = "update app.sessions set expires_at = now() + interval '30 days'";
    await db.admin(`${month} where account_id = $1`, [id]);
    const phone = { token: `test-address-${randomUUID()}`, zone: "Asia/Kolkata" };
    const kept = await call("PUT /me/devices", phone, { token });
    this.owners.set(String(kept.body.id), id);
    return String(kept.body.id);
  }
  async creator(): Promise<Rung> {
    const made = await owned(this.world.served.db);
    return { ...made, phone: await this.#phone(made.owner) };
  }
  async staff(...roles: string[]): Promise<Staff> {
    const made = await this.world.served.db.staff(...roles);
    await this.#phone({ id: made.id, token: made.viewer });
    return made;
  }
}
