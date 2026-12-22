// What a media worker has at hand for every job.
import type { Jobs } from "./jobs.ts";
import type { Judge } from "./judge.ts";
import type { Keep } from "./room.ts";
import type { Store } from "./store.ts";

export interface Shop extends Keep {
  jobs: Jobs;
  store: Store;
  judge: Judge;
  /** Holds one folder for every attempt that runs on this machine. */
  root: string;
  /** The seed of the content keys (seal.ts). Empty: nothing is sealed. */
  seal: string;
  log: (msg: string, facts?: Record<string, unknown>) => void;
}
