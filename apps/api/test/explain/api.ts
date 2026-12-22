import type { PoolClient } from "pg";

interface Target {
  role: string;
  db: string;
}
/** One step of a plan and the steps below it. */
export interface Plan {
  "Parent Relationship"?: string;
  "Relation Name"?: string;
  "Actual Loops": number;
  "Actual Rows": number;
  "Shared Hit Blocks": number;
  "Shared Read Blocks": number;
  Plans?: Plan[];
}
interface Explanation {
  Plan: Plan;
}

/** ANALYZE executes the statement. Only use fixture SQL and bind values separately. */
export async function explainAnalyze(
  client: PoolClient,
  sql: string,
  params: unknown[] = [],
): Promise<Explanation> {
  const target = await client.query<Target>(
    "select current_user as role, current_database() as db",
  );
  const caller = target.rows[0];
  if (
    caller?.role !== "app_user" ||
    !/^t_[a-z0-9_]+_(?:[a-f0-9]{8}|[a-f0-9]{16})$/.test(caller.db)
  ) {
    throw new Error("EXPLAIN requires app_user on a disposable test database");
  }
  const result = await client.query<{ "QUERY PLAN": [Explanation] }>(
    `explain (analyze, buffers, format json) ${sql}`,
    params,
  );
  const explanation = result.rows[0]?.["QUERY PLAN"][0];
  if (!explanation) throw new Error("EXPLAIN returned no plan");
  return explanation;
}
