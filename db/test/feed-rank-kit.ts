// A catalogue whose watching a test plants, with the worker's ranking and builder beside it.
import { type Row, Stage } from "./drama.ts";
import { longer } from "./feed-member.ts";
import { clearWatching } from "./feed-watch.ts";
import { HOUR, channels, force, listsOf, plant, times } from "./feed-world.ts";

type Job = (desk: { pool: Stage["worker"]; worker: string }, now: Date) => Promise<number>;
interface Jobs {
  readonly refreshInputs: Job;
  readonly buildFeed: Job;
}
const DAY = 24 * HOUR;

export class RankKit {
  readonly s: Stage;
  private readonly jobs: Jobs;
  private readonly many: readonly string[];
  private constructor(s: Stage, jobs: Jobs, many: readonly string[]) {
    this.s = s;
    this.jobs = jobs;
    this.many = many;
  }

  static async open(tag: string, jobs: Jobs): Promise<RankKit> {
    const s = await Stage.open(tag);
    return new RankKit(s, jobs, await channels(s, 300));
  }

  /** No drama and no watching. */
  async clear(): Promise<void> {
    await clearWatching(this.s);
    await force(this.s, "truncate app.dramas, app.episodes, app.media_assets cascade");
  }

  /** One of three hundred channels. */
  channel(i: number): string {
    return this.many[i % this.many.length] ?? "";
  }

  /** Dramas of two episodes released `age` days ago, the first the newest, each on another channel. */
  async dramas(count: number, age = 60): Promise<string[]> {
    const made = await plant(
      this.s,
      times(count, (i) => ({ channel: this.channel(i), minutes: age * 1440 + i })),
    );
    await longer(this.s, made, 2);
    return made;
  }

  /** Counts the watching as the worker does so many days from now. */
  refresh(days = 0): Promise<number> {
    return this.jobs.refreshInputs(this.desk, new Date(Date.now() + days * DAY));
  }

  /** The Hindi list of a kind, as it is built that day. */
  async order(kind: string, days = 0): Promise<string[]> {
    await this.s.seed("truncate app.feed_lists");
    await this.jobs.buildFeed(this.desk, new Date(Date.now() + days * DAY));
    const all = await listsOf(this.s);
    const found = all.find((l) => l.kind === kind && l.genre === "" && l.language === "hi");
    return found?.dramas ?? [];
  }

  async inputs(drama: string): Promise<Row | undefined> {
    return (await this.s.seed("select * from app.rank_inputs where drama_id = $1", [drama]))[0];
  }

  private get desk() {
    return { pool: this.s.worker, worker: "w-1" };
  }
}
