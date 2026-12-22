// Both video suppliers as local doubles, with files on a disk behind them.
import { generateKeyPairSync } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { type Edge, type Options, startEdge } from "../../scripts/drama/edge-double.ts";
import { atEnd, type Json } from "./drama-lab.ts";

export const SUPPLIERS = ["cloudfront", "bunny"] as const;
export type Supplier = (typeof SUPPLIERS)[number];
export const FILES = [
  "master.m3u8",
  "360/index.m3u8",
  "360/init.mp4",
  "360/000.m4s",
  "card.jpg",
  "captions/hi.vtt",
];
/** Every kind of file that a package has or may get. */
export const KINDS = [...FILES, "audio/hi/000.m4s", "strip.vtt", "download/360.mp4"];
export const folder = await mkdtemp(join(tmpdir(), "drama-"));
atEnd(() => rm(folder, { recursive: true }));

const pem = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  }).privateKey;
export type EdgeEnv = Record<`EDGE_${string}`, string>;
/** The EDGE_* settings of one supplier: what the API, the worker and the double are given. */
export async function edgeEnv(supplier: Supplier): Promise<EdgeEnv> {
  const base = `http://127.0.0.1:${await freePort()}`;
  return {
    EDGE_SUPPLIER: supplier,
    EDGE_BASE_URL: base,
    EDGE_KEY_ID: "K2TESTKEY",
    EDGE_SIGNING_KEY: supplier === "bunny" ? "a-zone-key-for-tests" : pem(),
    EDGE_PURGE_URL: base,
    EDGE_PURGE_TARGET: "E2TESTZONE",
    EDGE_PURGE_KEY_ID: "purge-id-for-tests",
    EDGE_PURGE_SECRET: "purge-secret-for-tests",
    EDGE_LIST_TARGET: "arn:aws:cloudfront::000000000000:key-value-store/test-list",
    EDGE_LIST_URL: base,
    EDGE_PUBLISH_URL: base,
    EDGE_PUBLISH_TARGET: "test-check",
    EDGE_PUBLISH_KEY_ID: "publish-id-for-tests",
    EDGE_PUBLISH_SECRET: "publish-secret-for-tests",
  };
}
export async function openDouble(env: EdgeEnv, options?: Options): Promise<Edge> {
  const edge = await startEdge(env, folder, options);
  atEnd(() => edge.close());
  return edge;
}

/** The package store as a folder. */
export const store = {
  get: (key: string, file: string): Promise<void> => cp(join(folder, key), file),
  list: async (prefix: string): Promise<{ key: string }[]> => {
    if (!existsSync(join(folder, prefix))) return [];
    const found = await readdir(join(folder, prefix), { recursive: true, withFileTypes: true });
    return found
      .filter((f) => f.isFile())
      .map((f) => ({ key: join(f.parentPath, f.name).slice(folder.length + 1) }));
  },
  copy: async (from: string, to: string): Promise<void> => {
    await mkdir(dirname(join(folder, to)), { recursive: true });
    await cp(join(folder, from), join(folder, to));
  },
  remove: (prefix: string): Promise<void> =>
    rm(join(folder, prefix), { recursive: true, force: true }),
  putJson: async (key: string, text: string): Promise<void> => {
    await mkdir(dirname(join(folder, key)), { recursive: true });
    await writeFile(join(folder, key), text);
  },
};
export async function putFiles(drama: Json, files = FILES): Promise<void> {
  for (const e of drama.episodes)
    for (const file of files)
      await store.putJson(["p", drama.id, e.package, file].join("/"), [e.package, file].join(":"));
}

/** A base address and what goes behind the "?" of every file below it, as the API answers it. */
export interface Signed {
  base: string;
  query: string;
}
export async function get(
  signed: Signed,
  path: string,
  query = signed.query,
): Promise<{ status: number; text: string }> {
  const r = await fetch(`${signed.base}${path}${query === "" ? "" : `?${query}`}`);
  return { status: r.status, text: await r.text() };
}
