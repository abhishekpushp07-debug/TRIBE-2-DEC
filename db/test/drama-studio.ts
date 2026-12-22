// One creator with a channel who works on dramas by plain SQL as the API's login: what the database itself allows.
import { type Account, type Row, Stage, only } from "./drama.ts";

type Values = Record<string, unknown>;
const DETAILS = { title: "T", language: "hi", genres: ["family"], rating: "U", ai_made: false };

export class Studio {
  readonly s: Stage;
  readonly creator: Account;
  readonly channel: string;
  private constructor(s: Stage, creator: Account, channel: string) {
    this.s = s;
    this.creator = creator;
    this.channel = channel;
  }

  static async open(tag: string): Promise<Studio> {
    const s = await Stage.open(tag);
    return Studio.of(s);
  }
  /** Another creator on the same stage. */
  static async of(s: Stage): Promise<Studio> {
    const creator = await s.account();
    const add = "insert into app.channels (owner_id, name) values ($1, 'Test') returning id";
    return new Studio(s, creator, only(await s.as(creator, add, [creator.id])).id);
  }

  async drama(more: Values = {}): Promise<string> {
    const all = { channel_id: this.channel, owner_id: this.creator.id, ...DETAILS, ...more };
    const places = Object.keys(all).map((_, i) => `$${i + 1}`);
    const add = `insert into app.dramas (${Object.keys(all).join(", ")}) values (${places.join(", ")}) returning id`;
    return only(await this.s.as(this.creator, add, Object.values(all))).id;
  }
  /** A drama with `count` ready episodes, all still private. */
  async slots(count: number, more: Values = {}): Promise<string> {
    const id = await this.drama(more);
    const add =
      "insert into app.episodes (drama_id, owner_id, number) select $1, $2, generate_series(1, $3::int)";
    await this.s.as(this.creator, add, [id, this.creator.id, count]);
    await this.s.ready(id);
    return id;
  }
  /** A public drama with `count` public episodes. */
  async released(count: number, more: Values = {}): Promise<string> {
    const id = await this.slots(count, more);
    await this.set(id, "state = 'published'");
    if (count > 0) await this.episodes(id, [1, Math.min(count, 5)], "state = 'published'");
    if (count > 5) await this.episodes(id, [6, count], "state = 'published'");
    return id;
  }

  set(id: string, change: string): Promise<Row[]> {
    return this.s.as(this.creator, `update app.dramas set ${change} where id = $1 returning id`, [
      id,
    ]);
  }
  episodes(id: string, [from, to]: readonly [number, number], change: string): Promise<Row[]> {
    const edit = `update app.episodes set ${change} where drama_id = $1 and number between $2 and $3 returning id`;
    return this.s.as(this.creator, edit, [id, from, to]);
  }
  /** One value of a drama as it stands, written as text. */
  async value(id: string, expression: string): Promise<string | null> {
    const read = `select (${expression})::text as word from app.dramas d where id = $1`;
    return only(await this.s.seed(read, [id])).word;
  }
}
