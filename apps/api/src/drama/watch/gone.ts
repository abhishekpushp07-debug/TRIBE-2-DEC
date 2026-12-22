// VD-704: the answer to a watch record tells the phone to stop an episode that was taken down, also when it is wholly loaded.
// The list is short (what left the public in the last hours) and is kept in memory, so the hot path asks the database for nothing.
import { db } from "../../db";
import { log } from "../../log";
import { codeOf } from "./answer";
import { now } from "./limit";

const FRESH = 3_000;
const STALE = 10_000;
// Read without an identity, so row security shows only what is public: an episode that came back is off the list.
const GONE = `select g.episode_id as id from app.episodes_gone g where not exists (select from app.episodes e
    join app.dramas d on d.id = e.drama_id join app.channels c on c.id = d.channel_id and c.state = 'active' where e.id = g.episode_id)
  order by g.at desc limit 20000`;

class GoneList {
  private ids = new Set<string>();
  private read = 0;
  private reading: Promise<void> | null = null;

  /** The episodes of this call that must stop now. */
  async among(episodes: readonly string[]): Promise<string[]> {
    const age = now() - this.read;
    if (age > FRESH) this.reading ??= this.load();
    if (age > STALE) await this.reading;
    return this.ids.size === 0 ? [] : [...new Set(episodes)].filter((id) => this.ids.has(id));
  }
  private async load(): Promise<void> {
    try {
      const { rows } = await db().query<{ id: string }>(GONE);
      this.ids = new Set(rows.map((row) => row.id));
    } catch (error) {
      // The records are stored and the phone must hear so. Often nobody waits for this read, so what it throws would end the
      // process: the list stays as it was and is asked for again in a few seconds.
      log("watch_gone_error", { code: codeOf(error) });
    } finally {
      this.read = now();
      this.reading = null;
    }
  }
}
export const gone = new GoneList();
