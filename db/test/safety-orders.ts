// Orders of courts and officers as staff enter them (VD-705.06): the API, a store for the papers and the edge, all on the clock of
// a Phones.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openStore } from "../../packages/store/dist/src/index.js";
import { front, type Front } from "../../packages/store/dist/test/front.js";
import { type Edge, edgeOf } from "./safety-edge.ts";
import type { Answer, Row, Staff } from "./safety-kit.ts";
import { Phones } from "./safety-phones.ts";

const FULL = {
  number: "W.P. 44/2027",
  officer: "Registrar of a test court",
  law: "IT Act, section 79",
  links: "the whole drama",
};
export type Part = keyof typeof FULL | "papers";
export interface Order {
  drama: string;
  id: string;
  /** The answer to the first entry, and to the last. */
  first: Answer;
  missing: string[];
}
interface Grant {
  url: string;
  headers: Record<string, string>;
}
const isGrant = (x: unknown): x is Grant => typeof x === "object" && x !== null && "url" in x;
const missingIn = ({ missing }: Row): string[] =>
  Array.isArray(missing) ? missing.map(String) : [];

export class Registry {
  readonly phones: Phones;
  readonly edge: Edge;
  readonly #door: Front;
  private constructor(phones: Phones, edge: Edge, door: Front) {
    this.phones = phones;
    this.edge = edge;
    this.#door = door;
  }
  static async open(tag: string): Promise<Registry> {
    const [door, phones] = [await front(), new Phones()];
    const store = openStore(door.env);
    if (store === null) throw new Error("the store has its settings");
    const { served } = await phones.open(tag, door.env);
    return new Registry(phones, edgeOf(served.db, store), door);
  }
  async close(): Promise<void> {
    await this.phones.world.served.close();
    this.#door.close();
  }
  /** An order that lacks these parts, entered with its paper unless that is one of them. */
  async enter(staff: Staff, receivedAt: Date, ...without: Part[]): Promise<Order> {
    const { db, call } = this.phones.world.served;
    const drama = (await db.drama()).id;
    const parts = Object.fromEntries(
      Object.entries(FULL).filter(([part]) => !without.some((w) => w === part)),
    );
    const about = { kind: "drama", id: drama, receivedAt: receivedAt.toISOString() };
    const first = await call("POST /staff/orders", { ...about, ...parts }, staff);
    assert.equal(first.status, 201);
    const id = String(first.body.caseId);
    const missing = without.includes("papers")
      ? missingIn(first.body)
      : await this.paper(staff, id);
    return { drama, id, first, missing };
  }
  /** Sends one paper to the store and enters it; answers what the order still lacks. */
  async paper(staff: Staff, order: string): Promise<string[]> {
    const { call } = this.phones.world.served;
    const bytes = Buffer.from(`%PDF-1.7 a paper of ${order}`);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const paper = { sha256, bytes: bytes.length, type: "application/pdf" };
    const ask = (): Promise<Answer> => call(`POST /staff/orders/${order}/papers`, paper, staff);
    const { status, body } = await ask();
    assert.equal(status, 200);
    assert.ok(isGrant(body.upload), "an address for a paper that has not arrived");
    const { url } = body.upload;
    const headers = Object.entries(body.upload.headers).filter(([h]) => h !== "content-length");
    const put = await fetch(url, { method: "PUT", headers, body: bytes });
    assert.equal(put.status, 200);
    const entered = await ask();
    assert.deepEqual([entered.status, entered.body.upload], [200, null]);
    return missingIn(entered.body);
  }
  async remove(staff: Staff, { id }: Order): Promise<void> {
    const { call } = this.phones.world.served;
    const path = `POST /staff/cases/${id}`;
    assert.equal((await call(`${path}/claim`, { version: 1 }, staff)).status, 200);
    const decision = { version: 2, decision: "remove" };
    assert.equal((await call(`${path}/decide`, decision, staff)).status, 200);
  }
  async times(orders: Order[]): Promise<Row[]> {
    const sql = `select id, opened_at, due_at, decide_by, decided_at, proved_at, in_time from app.cases where id = any ($1) order by opened_at, id`;
    return this.phones.world.served.db.admin(sql, [orders.map((o) => o.id)]);
  }
}
