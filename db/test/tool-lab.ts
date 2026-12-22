// A tool of the operators as it is started: a process of its own with its settings, and an empty object store behind it.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { openStore, type Store } from "../../packages/store/dist/src/index.js";
import { front } from "../../packages/store/dist/test/front.js";
import { atEnd } from "./drama-lab.ts";

interface Done {
  code: number;
  out: string;
  err: string;
}
export interface Tool {
  env: Record<string, string | undefined>;
  store: Store;
  run: (...words: string[]) => Promise<Done>;
}
export async function toolSite(path: string, settings: Record<string, string>): Promise<Tool> {
  const door = await front();
  atEnd(() => {
    door.close();
    return Promise.resolve();
  });
  const store = openStore(door.env);
  assert.ok(store);
  const env = { PATH: process.env.PATH, ...door.env, ...settings };
  const how = { cwd: new URL("../..", import.meta.url), env };
  const run: Tool["run"] = (...words) =>
    new Promise((done) => {
      execFile(process.execPath, [path, ...words], how, (error, out, err) => {
        done({ code: Number(error?.code ?? 0), out, err });
      });
    });
  return { env, store, run };
}
