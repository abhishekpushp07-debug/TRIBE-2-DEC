// What is done to a creator's things, through the API: one act for each kind of notice (VD-706). Each is made ready first; its
// last step is what writes the notice.
import assert from "node:assert/strict";
import type { Served } from "./safety-api.ts";
import {
  type Answer,
  type Drama,
  owned,
  type Person,
  type Row,
  rowsOf,
  type Staff,
} from "./safety-kit.ts";

export interface Creator {
  d: Drama;
  owner: Person;
}
export type Step = () => Promise<Answer>;
/** Where the breach is in every act of this file: the third episode, 1:05. */
export const SECOND = 65;
export const placeOf = (d: Drama): string => String(d.episodes[2]);
/** Words of a reporter that no creator may ever read. */
const TOLD = { text: "marker-words", contact: "marker-contact@example.invalid" };

export class Desk {
  readonly #served: Served;
  readonly #reviewer: Staff;
  readonly #senior: Staff;
  private constructor(served: Served, [reviewer, senior]: [Staff, Staff]) {
    this.#served = served;
    [this.#reviewer, this.#senior] = [reviewer, senior];
  }
  static async open(served: Served): Promise<Desk> {
    return new Desk(served, [await served.db.staff("reviewer"), await served.db.staff("senior")]);
  }
  creator(): Promise<Creator> {
    return owned(this.#served.db);
  }
  report(episode: string, category: string): Promise<Answer> {
    const told = { kind: "episode", id: episode, category, second: SECOND, ...TOLD };
    return this.#served.call("POST /public/reports", told);
  }
  /** The open case of a thing, taken by staff: what is left is the decision. */
  async taken(target: string, decision: object, by: Staff = this.#reviewer): Promise<Step> {
    const sql = "select id, version from app.cases where target_id = $1 and state = 'open'";
    const [c] = await this.#served.db.admin(sql, [target]);
    const path = `POST /staff/cases/${String(c?.id)}`;
    const claim = await this.#served.call(`${path}/claim`, { version: c?.version }, by);
    assert.equal(claim.status, 200, "the case is taken");
    return () =>
      this.#served.call(`${path}/decide`, { version: claim.body.version, ...decision }, by);
  }
  /** A report on an episode, and its case taken by staff. */
  async judged(episode: string, category: string, decision: object): Promise<Step> {
    assert.equal((await this.report(episode, category)).status, 201);
    return this.taken(episode, decision);
  }
  async claimed(episode: string): Promise<Step> {
    const [name, email] = ["Marker Person", "marker-claimant@example.invalid"];
    const claim = { kind: "episode", ids: [episode], work: "My film", proof: "marker-proof" };
    const stated = { goodFaith: true, accurate: true, signature: name };
    const claimant = { name, address: "Marker Street 7", email };
    const filed = await this.#served.call("POST /public/claims", { ...claim, ...stated, claimant });
    assert.equal(filed.status, 201);
    return this.taken(episode, { decision: "remove" });
  }
  rate(d: Drama): Step {
    const place = { episode: placeOf(d), second: SECOND };
    const input = { rating: "UA16", descriptors: ["violence"], place };
    return () => this.#served.call(`POST /staff/dramas/${d.id}/rating`, input, this.#reviewer);
  }
  /** Removals with a strike for other episodes of the drama, one for each rule named. */
  async struck(d: Drama, rules: string[]): Promise<void> {
    for (const [i, rule] of rules.entries()) {
      const decide = await this.judged(String(d.episodes[3 + i]), rule, STRIKE);
      assert.equal((await decide()).status, 200);
    }
  }
  /** Three strikes within 90 days: what is left is a senior's word about the channel. */
  async thrice(d: Drama): Promise<Step> {
    await this.struck(d, ["hate", "privacy", "harassment"]);
    assert.equal((await (await this.judged(placeOf(d), "violence", STRIKE))()).status, 200);
    return this.taken(d.channel, { decision: "remove" }, this.#senior);
  }
}
const REMOVE = { decision: "remove" };
const STRIKE = { decision: "remove", strike: true };
/** The eight kinds of decision, and the rule that each one names here. */
export const ACTS: Record<
  string,
  { rule: string; ready: (desk: Desk, d: Drama) => Promise<Step> }
> = {
  held: {
    rule: "intimate_image",
    ready: (desk, d) => Promise.resolve(() => desk.report(placeOf(d), "intimate_image")),
  },
  removed: { rule: "violence", ready: (desk, d) => desk.judged(placeOf(d), "violence", REMOVE) },
  frozen: {
    rule: "safety_review",
    ready: (desk, d) => Promise.resolve(() => desk.report(placeOf(d), "underage")),
  },
  warning: { rule: "violence", ready: (desk, d) => desk.judged(placeOf(d), "violence", STRIKE) },
  strike: {
    rule: "violence",
    ready: async (desk, d) => {
      await desk.struck(d, ["hate"]);
      return desk.judged(placeOf(d), "violence", STRIKE);
    },
  },
  channel_ended: { rule: "channel_end", ready: (desk, d) => desk.thrice(d) },
  labelled: {
    rule: "unlabelled_ai",
    ready: (desk, d) => desk.judged(placeOf(d), "unlabelled_ai", { decision: "label_ai" }),
  },
  rated: { rule: "age_rating", ready: (desk, d) => Promise.resolve(desk.rate(d)) },
};
/** The notices of one kind that a creator reads. */
export async function noticesOf(served: Served, who: Person, kind: string): Promise<Row[]> {
  const list = await served.call("GET /me/notices", null, who);
  assert.equal(list.status, 200);
  return rowsOf(list.body.items).filter((n) => n.kind === kind);
}
