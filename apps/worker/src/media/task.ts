// What every kind of media job shares: the master, the verdict, the package it writes, and the one transaction at its end.
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { download, type Master } from "./download.ts";
import { Lost, type Asset, type Job, type Lease } from "./jobs.ts";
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

  /** Works under the fence, or stops: a worker that lost its file writes nothing. */
  async fenced<T>(work: (c: PoolClient) => Promise<T>): Promise<T> {
    const done: { value: T }[] = [];
    await this.shop.jobs.hold(this.job, async (c) => done.push({ value: await work(c) }));
    const [answer] = done;
    if (answer === undefined) throw new Lost();
    return answer.value;
  }

  /** The uploaded file, checked against its checksums, and whether it says that it was made with AI. */
  async master(): Promise<Master & { ai: boolean }> {
    const { asset } = this.job;
    this.report("download", 1);
    const master = await download(this.shop.store, asset, this);
    this.report("inspect", 10);
    const marks = await readMarks(master.file);
    await this.fenced((c) =>
      c.query("update app.media_assets set sha256 = $2, ai_marks = $3 where id = $1", [
        asset.id,
        master.sha256,
        marks,
      ]),
    );
    return { ...master, ai: marks.ai === "yes" || asset.ai_made === true };
  }

  /** A new unguessable address. The job names it before the first file is written, so that a sweep can find the rest. */
  async open(): Promise<Place> {
    const { store } = this.shop;
    const { id, asset, stray } = this.job;
    if (stray !== null) await store.remove(folderOf(asset, stray));
    this.#package = randomBytes(16).toString("hex");
    await this.fenced((c) =>
      c.query("update app.media_jobs set package = $2 where id = $1", [id, this.#package]),
    );
    this.state = "open";
    return { store, folder: folderOf(asset, this.#package), dir: this.dir, signal: this.signal };
  }

  /** From here on the creator alone may look at the 360 quality. */
  async preview(): Promise<void> {
    await this.fenced((c) =>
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
    return this.fenced(async (c) => {
      const sql = "select app.judge_media($1, $2, $3) as counts";
      const { rows } = await c.query<{ counts: string }>(sql, [this.job.asset.id, sha256, told]);
      return rows[0]?.counts ?? "";
    });
  }

  /** The end: package, digest, state and pointer in one transaction, or nothing. Answers "ready" or "review". */
  async close(result: Result | null): Promise<string> {
    const { id, asset } = this.job;
    if (result) this.state = "closing";
    let answer = "";
    const held = await this.shop.jobs.finish(this.job, async (c) => {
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

const take = (c: PoolClient, id: string, r: Result & { package: string }) =>
  c.query(
    `update app.media_assets set package = $2, digest = $3, manifest = $4, files = $5, duration_ms = $6, width = $7,
       height = $8, notes = $9 where id = $1`,
    [id, r.package, r.digest, r.manifest, r.files, r.durationMs, r.width, r.height, r.notes],
  );
