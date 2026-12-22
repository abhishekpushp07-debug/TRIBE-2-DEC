// What a media worker has at hand for every job.
import type { AgeModel } from "./faces.ts";
import type { Jobs } from "./jobs.ts";
import type { Judge } from "./judge.ts";
import type { Keep } from "./room.ts";
import type { Store } from "./store.ts";

export interface Shop extends Keep {
  jobs: Jobs;
  store: Store;
  judge: Judge;
  /** Without one, whatever the judge marks goes to the child safety lane. */
  ages?: AgeModel | undefined;
  /** Holds one folder for every attempt that runs on this machine. */
  root: string;
  log: (msg: string, facts?: Record<string, unknown>) => void;
}
