// VD-307: the two suppliers' purge calls: their settings, and the signature of one of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creator, edgeHandlers, openPurge, signV4 } from "../../../db/test/purge-lab.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { worker } from "../../../db/test/drama-lab.ts";

test("an edge without a package store, or with bad purge settings, never says done", async () => {
  const env = await edgeEnv("cloudfront");
  assert.equal(openPurge({ ...env, EDGE_SUPPLIER: "" }), null);
  const bad = {
    EDGE_SUPPLIER: "other",
    EDGE_PURGE_TARGET: "",
    EDGE_PURGE_KEY_ID: "",
    EDGE_PURGE_SECRET: "",
  };
  for (const [key, value] of Object.entries(bad))
    assert.throws(() => openPurge({ ...env, [key]: value }), new RegExp(`Invalid ${key}`, "u"));
  const job = {
    id: "1",
    op_key: "edge.purge:1",
    subject_id: creator.id,
    payload: { moves: { ["a".repeat(32)]: null } },
  };
  const handlers = edgeHandlers({ purge: openPurge(env), store: null, pool: worker });
  for (const topic of ["edge.purge", "edge.block"])
    await assert.rejects(handlers[topic].remote(job), /package store/u);
});

test("the AWS signature matches the worked example in the AWS documentation", () => {
  const headers = signV4(
    {
      method: "GET",
      url: "https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08",
      type: "application/x-www-form-urlencoded; charset=utf-8",
      body: "",
    },
    {
      id: "AKIDEXAMPLE",
      secret: ["wJalrXUtnFEMI", "K7MDENG+bPxRfiCYEXAMPLEKEY"].join("/"),
      region: "us-east-1",
      service: "iam",
    },
    new Date("2015-08-30T12:36:00Z"),
  );
  assert.match(
    headers.authorization,
    /Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7$/u,
  );
});
