// VD-917.03: does the live description start every program? Says which part is missing and leaves with 1.
//   node scripts/drama/describe-check.ts [file]
import { readFileSync } from "node:fs";
import { parse } from "yaml";

interface Part {
  readonly name?: string;
  readonly kind?: string;
  readonly instance_count?: number;
  readonly termination?: { readonly grace_period_seconds?: number };
  readonly envs?: readonly { readonly key: string }[];
}
interface Description {
  readonly services?: readonly Part[];
  readonly workers?: readonly Part[];
  readonly jobs?: readonly Part[];
}

// The file is ours and a wrong shape only means that parts are missing.
function description(file: string): Description {
  const read: unknown = parse(readFileSync(file, "utf8"));
  return typeof read === "object" && read !== null ? read : {};
}

const STOP_S = 30;
function missing({ services = [], workers = [], jobs = [] }: Description): string[] {
  const machines = (parts: readonly Part[], name: string): number =>
    parts.find((part) => part.name === name)?.instance_count ?? 0;
  const running = [...services, ...workers];
  const there = {
    api: machines(services, "api") >= 2,
    "quick worker": machines(workers, "quick-worker") >= 2,
    "media worker": machines(workers, "media-worker") >= 1,
    "migration first": jobs.some((job) => job.name === "migrate" && job.kind === "PRE_DEPLOY"),
    "stop time": running.every((part) => part.termination?.grace_period_seconds === STOP_S),
    "proxy hop count": services.every(({ envs = [] }) =>
      envs.some(({ key }) => key === "TRUST_PROXY_HOPS"),
    ),
  };
  return Object.entries(there).flatMap(([part, found]) => (found ? [] : [part]));
}

const [, , file = ".do/app.yaml"] = process.argv;
const gone = missing(description(file));
console.log(JSON.stringify({ ok: gone.length === 0, missing: gone }));
process.exitCode = gone.length === 0 ? 0 : 1;
