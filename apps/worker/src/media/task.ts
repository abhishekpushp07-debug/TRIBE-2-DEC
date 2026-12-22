// What every kind of media job shares: the master, the verdict, the package it writes, and the one transaction at its end.
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { download, type Master } from "./download.ts";
import { Lost, Refused, type Asset, type Job, type Lease } from "./jobs.ts";
import { POLICY, type Verdict } from "./judge.ts";
import { readMarks } from "./marks.ts";
import type { Files, Place } from "./pack.ts";
import type { Shop } from "./shop.ts";

export interface Result {
  files: Files;
  digest: string;
  manifest: unknown;
  durationMs?: number;
  width: number;
  height: number;
  /** What the creator should know although the file goes on. */
  notes: string[];
}

/** Episodes and trailers are sealed under p/. A cover that passed is public and has its own address under c/. */
export const folderOf = (asset: Pick<Asset, "kind" | "drama_id">, id: string): string =>
  `${asset.kind === "cover" ? "c" : "p"}/${asset.drama_id}/${id}/`;

export class Task {
  /** open: files may lie in the store that nobody points at. closing: the database may already point at them. */
  state: "empty" | "open" | "closing" = "empty";
  readonly shop: Shop;
  readonly job: Job;
  readonly dir: string;
  readonly signal: AbortSignal;
  readonly report: Lease["report"];
  #package = "";
  constructor(shop: Shop, job: Job, run: Pick<Task, "dir" | "signal" | "report">) {
    this.shop = shop;
    this.job = job;
    this.dir = run.dir;
    this.signal = run.signal;
    this.report = run.report;
  }

  /** Writes under the fence, or stops the work. */
  async #write(work: (c: PoolClient) => Promise<unknown>): Promise<void> {
    if (!(await this.shop.jobs.hold(this.job, work))) throw new Lost();
  }

  /** Stops the work for good when the database names a reason. */
  async refuse(ask: (c: PoolClient) => Promise<string | null>): Promise<void> {
    let reason = "";
    await this.#write(async (c) => {
      reason = (await ask(c)) ?? "";
    });
    if (reason) throw new Refused(reason);
  }

  /** The uploaded file, checked against its checksums, and whether it says that it was made with AI. What is held in one
   * place does not come in at another (VD-703.03). */
  async master(): Promise<Master & { ai: boolean }> {
    const { asset } = this.job;
    this.report("download", 1);
    const master = await download(this.shop.store, asset, this);
    this.report("inspect", 10);
    const marks = await readMarks(master.file);
    await this.refuse(async (c) => {
      await c.query("select app.lock_media($1)", [asset.id]);
      const facts = [asset.id, master.sha256, marks];
      await c.query("update app.media_assets set sha256 = $2, ai_marks = $3 where id = $1", facts);
      const sql = "select app.held_door($1) as reason";
      return (await c.query<{ reason: string | null }>(sql, [asset.id])).rows[0]?.reason ?? null;
    });
    return { ...master, ai: marks.ai === "yes" || asset.ai_made === true };
  }

  /** A new unguessable address. The job names it before the first file is written, so that a sweep can find the rest. */
  async open(): Promise<Place> {
    const { store } = this.shop;
    const { id, asset, stray } = this.job;
    if (stray !== null) await store.remove(folderOf(asset, stray));
    this.#package = randomBytes(16).toString("hex");
    await this.#write((c) =>
      c.query("update app.media_jobs set package = $2 where id = $1", [id, this.#package]),
    );
    this.state = "open";
    return { store, folder: folderOf(asset, this.#package), dir: this.dir, signal: this.signal };
  }

  /** From here on the creator alone may look at the 360 quality. */
  preview(): Promise<void> {
    return this.#write((c) =>
      c.query("update app.media_jobs set preview = true where id = $1", [this.job.id]),
    );
  }

  /** Stores the machine's verdict and answers what counts for this exact file; a person's word outranks it. */
  async judged(sha256: string, verdict: Verdict): Promise<string> {
    const told = {
      verdict: verdict.verdict,
      judge: verdict.away ? "away" : this.shop.judge.name,
      policy: POLICY,
      worst: verdict.worst,
      frames: verdict.frames,
    };
    let counts = "";
    await this.#write(async (c) => {
      const sql = "select app.judge_media($1, $2, $3) as counts";
      const { rows } = await c.query<{ counts: string }>(sql, [this.job.asset.id, sha256, told]);
      counts = rows[0]?.counts ?? "";
    });
    return counts;
  }

  /** The end: package, digest, state and pointer in one transaction, or nothing. Answers "ready", "review" or "rejected". */
  async close(result: Result | null): Promise<string> {
    const { id, asset } = this.job;
    if (result) this.state = "closing";
    let answer = "";
    const held = await this.shop.jobs.finish(this.job, async (c) => {
      await c.query("select app.lock_media($1)", [asset.id]);
      if (result) await take(c, asset.id, { ...result, package: this.#package });
      if (result) await c.query("update app.media_jobs set package = null where id = $1", [id]);
      const sql = "select app.settle_media($1) as answer";
      answer = (await c.query<{ answer: string }>(sql, [asset.id])).rows[0]?.answer ?? "";
    });
    if (held) return answer;
    if (result) this.state = "open";
    throw new Lost();
  }

  /** Removes what this attempt wrote. After an unclear commit nobody but the sweep may decide that. */
  async forget(): Promise<void> {
    if (this.state !== "open") return;
    try {
      await this.shop.store.remove(folderOf(this.job.asset, this.#package));
    } catch {
      this.shop.log("media_rest_left", { job: this.job.id }); // the sweep takes it
    }
  }
}

/** The first other episode of the drama that shows the very same file: a warning, no fault (VD-208.14). */
const TWIN = `select array_agg('SAME_FILE ' || t.number) from (
    select e.number from app.media_assets o join app.episodes e on e.id = o.episode_id
    where o.drama_id = m.drama_id and o.sha256 = m.sha256 and o.episode_id <> m.episode_id and e.state <> 'removed'
      and o.state not in ('expired', 'failed', 'rejected') order by e.number limit 1) t`;
const take = (c: PoolClient, id: string, r: Result & { package: string }) =>
  c.query(
    `update app.media_assets m set package = $2, digest = $3, manifest = $4, files = $5, duration_ms = $6, width = $7,
       height = $8, notes = $9 || coalesce((${TWIN}), '{}') where id = $1`,
    [id, r.package, r.digest, r.manifest, r.files, r.durationMs, r.width, r.height, r.notes],
  );
