// VD-619: the versions of a sell plan. Row security shows them to the team alone; the database gives each its number and time.
import type { PoolClient } from "pg";
import { salesOpen } from "@tribe/policy";
import type { PlanInput } from "@tribe/validators";
import { type Block, blocksOf } from "./blocks";

const PAGE = 30;
interface Version {
  version: number;
  state: "planned" | "on" | "off";
  from_episode: number;
  block_size: number | null;
  price_rupees: number;
  currency: string;
  access_days: number | null;
  created_at: Date;
}
export interface Plan {
  /** Newest first: the first one is the plan that counts, or counted at the moment that was asked for. */
  versions: Version[];
  /** The first one over the episodes of today. */
  blocks: Block[];
  /** What is out and free stays free, so no plan with an earlier wall can be switched on. */
  lowest_from_episode: number;
  /** False: no money moves, whatever a plan says. */
  sales_open: boolean;
}

export async function planOf(c: PoolClient, drama: string, at?: string): Promise<Plan> {
  const { rows: versions } = await c.query<Version>(
    `select version, state, from_episode, block_size, (price_paise / 100)::int as price_rupees, currency, access_days, created_at
     from app.sell_plans where drama_id = $1 and created_at <= coalesce($2::timestamptz, 'infinity') order by version desc limit ${PAGE}`,
    [drama, at],
  );
  const { rows } = await c.query<{ numbers: number[]; lowest: number }>(
    `select coalesce(array_agg(e.number order by e.number) filter (where e.number >= 6), '{}') as numbers,
       greatest(6, 1 + max(e.number) filter (where e.published_at is not null and e.number <= d.free_episodes)) as lowest
     from app.dramas d left join app.episodes e on e.drama_id = d.id where d.id = $1`,
    [drama],
  );
  const [newest] = versions;
  return {
    versions,
    blocks: newest ? blocksOf(rows[0]?.numbers ?? [], newest) : [],
    lowest_from_episode: rows[0]?.lowest ?? 6,
    sales_open: salesOpen(),
  };
}

export async function versionOf(c: PoolClient, drama: string): Promise<number> {
  const newest =
    "select coalesce(max(version), 0) as version from app.sell_plans where drama_id = $1";
  return (await c.query<{ version: number }>(newest, [drama])).rows[0]?.version ?? 0;
}
/** A switch brings no terms: the database keeps those of the version before it. */
export async function savePlan(c: PoolClient, drama: string, plan: PlanInput): Promise<void> {
  const terms =
    plan.state === "planned"
      ? [plan.from_episode, plan.block_size, plan.price_rupees * 100, plan.access_days]
      : [null, null, null, null];
  await c.query(
    "insert into app.sell_plans (drama_id, state, from_episode, block_size, price_paise, access_days) values ($1, $2, $3, $4, $5, $6)",
    [drama, plan.state, ...terms],
  );
}
