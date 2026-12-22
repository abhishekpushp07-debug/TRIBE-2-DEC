// Parse the checked-in template only. Do not read or print any owner's deployment file.
import assert from "node:assert/strict";
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { parseDocument } from "yaml";

const path = ".do/app.yaml";
const github = {
  repo: "abhishekpushp07-debug/TRIBE-2-DEC",
  branch: "tribe",
  deploy_on_push: false,
};
const runtime = {
  github,
  environment_slug: "node-js",
  instance_size_slug: "apps-s-1vcpu-0.5gb",
  instance_count: 1,
};
const ca = { key: "CA_CERT", scope: "RUN_TIME", value: "${db.CA_CERT}" };

function readSpec(file = path) {
  assert.ok(existsSync(file), "Missing preview specification");
  const document = parseDocument(readFileSync(file, "utf8"));
  assert.equal(document.errors.length + document.warnings.length, 0, "Invalid YAML");
  /** @type {unknown} */
  const app = document.toJS({ maxAliasCount: 0 });
  assert.ok(typeof app === "object" && app !== null && !Array.isArray(app));
  return app;
}

/** @param {string} field @param {unknown} expected */
function check(field, expected) {
  assert.ok(
    isDeepStrictEqual(Reflect.get(readSpec(), field), expected),
    `Unexpected ${field} configuration`,
  );
}

test("Q preview requires a private managed database and explicit deployment", () => {
  check("databases", [
    {
      name: "db",
      engine: "PG",
      version: "18",
      production: true,
      cluster_name: "REPLACE_CLUSTER_NAME",
      db_name: "REPLACE_DATABASE_NAME",
      db_user: "owner_migrator",
    },
  ]);
  check("vpc", { id: "REPLACE_VPC_UUID" });
  check("region", "blr");
  check("name", "tribe-preview");
  assert.ok(
    isDeepStrictEqual(Object.keys(readSpec()).sort(), [
      "databases",
      "ingress",
      "jobs",
      "name",
      "region",
      "services",
      "static_sites",
      "vpc",
    ]),
  );
});

test("Q preview preserves the API path and limits static output to the landing page", () => {
  check("ingress", {
    rules: [
      {
        match: { path: { prefix: "/api" } },
        component: { name: "api", preserve_path_prefix: true },
      },
      { match: { path: { prefix: "/" } }, component: { name: "website" } },
    ],
  });
  check("static_sites", [
    {
      name: "website",
      github,
      environment_slug: "html",
      source_dir: "apps/web",
      output_dir: "public",
    },
  ]);
  assert.ok(lstatSync("apps/web/public").isDirectory());
  assert.deepEqual(readdirSync("apps/web/public"), ["index.html"]);
  assert.ok(lstatSync("apps/web/public/index.html").isFile());
  const html = readFileSync("apps/web/public/index.html", "utf8");
  assert.match(html, /<title>Tribe/);
  assert.doesNotMatch(html, /<script|<form|<iframe|\b(?:src|href)=/i);
});

test("Q preview runs the production API with separate readiness and liveness", () => {
  const secrets = ["DATABASE_URL", "SMS_API_KEY", "AUTH_PEPPER", "REVIEW_PHONE", "REVIEW_CODE"];
  check("services", [
    {
      name: "api",
      ...runtime,
      build_command: "npm run build:preview --workspace @tribe/api",
      run_command: "node apps/api/dist-prod/src/main.js",
      http_port: 8002,
      health_check: { http_path: "/api/health", timeout_seconds: 3 },
      liveness_health_check: { port: 8002 },
      envs: [
        { key: "HOST", scope: "RUN_TIME", value: "0.0.0.0" },
        ca,
        ...secrets.map((key) => ({ key, scope: "RUN_TIME", type: "SECRET" })),
        ...["STORE_ENDPOINT", "STORE_REGION", "STORE_BUCKET"].map((key) => ({
          key,
          scope: "RUN_TIME",
        })),
        ...["STORE_KEY_ID", "STORE_SECRET"].map((key) => ({
          key,
          scope: "RUN_TIME",
          type: "SECRET",
        })),
      ],
    },
  ]);
});

test("Q preview keeps migration credentials exclusive to the pre-deploy job", () => {
  check("jobs", [
    {
      name: "migrate",
      ...runtime,
      kind: "PRE_DEPLOY",
      build_command: "node --check db/migrate.mjs",
      run_command: "node db/migrate.mjs up",
      envs: [{ key: "DATABASE_URL", scope: "RUN_TIME", value: "${db.DATABASE_PRIVATE_URL}" }, ca],
    },
  ]);
});

test("Q preview builds the API workspace with its production configuration", () => {
  const manifest = readSpec("apps/api/package.json");
  /** @type {unknown} */
  const scripts = Reflect.get(manifest, "scripts");
  assert.ok(typeof scripts === "object" && scripts !== null, "Missing API workspace scripts");
  assert.equal(
    Reflect.get(scripts, "build:preview"),
    "tsc -b ../../packages/validators ../../packages/policy ../../packages/store && tsc -p tsconfig.prod.json",
  );
});
