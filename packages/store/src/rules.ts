// VD-201.07 and .08. Setting up a bucket. Run it once per bucket, and again after any change; a second run changes nothing:
//   node packages/store/dist/src/rules.js <the edge's key> <web origin> [<web origin> ...]    with the five STORE_ settings
// It leaves two rules: a browser may send parts from our own web origins only, and the edge's key may open packages (p/), the
// pictures everybody may see (c/) and the list of what the edge refuses, never a master (m/). Nothing in the bucket is public.
// The supplier's own switch against public access stays on.
import { isDeepStrictEqual } from "node:util";
import * as s3 from "@aws-sdk/client-s3";
import { loadConfig } from "@tribe/policy";
import { openBucket, StoreUnavailable, type Bucket, type Settings } from "./client.ts";

interface Wanted {
  edge: string;
  origins: string[];
}

async function setOrigins(bucket: Bucket, origins: string[]): Promise<number> {
  const at = { Bucket: bucket.name };
  const rule = {
    AllowedOrigins: origins,
    AllowedMethods: ["PUT"],
    AllowedHeaders: ["content-type", "x-amz-checksum-sha256"],
    MaxAgeSeconds: 3600,
  };
  const ask = new s3.GetBucketCorsCommand(at);
  const now = await bucket.call("store.cors", (limit) => bucket.client.send(ask, limit), [
    "NoSuchCORSConfiguration",
  ]);
  if (isDeepStrictEqual(now?.CORSRules, [rule])) return 0;
  const put = new s3.PutBucketCorsCommand({ ...at, CORSConfiguration: { CORSRules: [rule] } });
  await bucket.call("store.cors", (limit) => bucket.client.send(put, limit));
  return 1;
}

async function setReader(bucket: Bucket, edge: string): Promise<number> {
  const at = { Bucket: bucket.name };
  const read = {
    Effect: "Allow",
    Principal: { AWS: [edge] },
    Action: ["s3:GetObject"],
    Resource: ["p/*", "c/*", "edge/blocked.json"].map(
      (key) => `arn:aws:s3:::${bucket.name}/${key}`,
    ),
  };
  const policy = { Version: "2012-10-17", Statement: [read] };
  const ask = new s3.GetBucketPolicyCommand(at);
  const now = await bucket.call("store.policy", (limit) => bucket.client.send(ask, limit), [
    "NoSuchBucketPolicy",
  ]);
  if (isDeepStrictEqual(JSON.parse(now?.Policy ?? "null"), policy)) return 0;
  const put = new s3.PutBucketPolicyCommand({ ...at, Policy: JSON.stringify(policy) });
  await bucket.call("store.policy", (limit) => bucket.client.send(put, limit));
  return 1;
}

/** Gives the bucket its two rules and answers how many of them had to change. */
export async function setRules(cfg: Settings, { edge, origins }: Wanted): Promise<number> {
  const bucket = openBucket(cfg);
  if (!bucket) throw new StoreUnavailable("a STORE_ setting is missing");
  return (await setOrigins(bucket, origins)) + (await setReader(bucket, edge));
}

if (import.meta.main) {
  const [edge, ...origins] = process.argv.slice(2);
  const right = origins.filter(
    (origin) => origin.startsWith("https:") && URL.parse(origin)?.origin === origin,
  );
  if (edge === undefined || right.length === 0 || right.length < origins.length) {
    throw new Error("usage: rules.js <the edge's key> <https origin> [<https origin> ...]");
  }
  // The registry asks every program for its database; this one has none.
  const cfg = loadConfig("worker", { ...process.env, DATABASE_URL: "none" });
  console.log(`${await setRules(cfg, { edge, origins })} rules changed`);
}
