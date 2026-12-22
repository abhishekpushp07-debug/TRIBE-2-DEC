// One built API on a database of its own, for the safety lane's endpoint tests.
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { type Call, type Lab, caller, lab } from "./safety-kit.ts";

export interface Served {
  db: Lab;
  api: Api;
  call: Call;
  /** One more process of the API on the same database, with other settings where it is told so. */
  twin: (more?: Record<string, string>) => Promise<{ api: Api; call: Call }>;
  close: () => Promise<void>;
}
export const TEST_KEY = `t1:${"11".repeat(32)}`; // used nowhere else
/** Call `close` in an after hook. */
export async function served(tag: string, env: Record<string, string> = {}): Promise<Served> {
  const db = await lab(tag);
  const base = { DATABASE_URL: db.urls.app_user, SAFETY_KEY: TEST_KEY, API_ENABLE_TEST_PROBE: "0" };
  const api = await startApi({ ...base, ...env });
  const running = [api];
  const twin: Served["twin"] = async (more = {}) => {
    const other = await startApi({ ...base, ...env, ...more });
    running.push(other);
    return { api: other, call: caller(other.url) };
  };
  const close = async (): Promise<void> => {
    await Promise.all(running.map((a) => a.stop()));
    await db.close();
  };
  return { db, api, call: caller(api.url), twin, close };
}
