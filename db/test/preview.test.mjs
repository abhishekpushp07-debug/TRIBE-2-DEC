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
      "workers",
    ]),
  );
});

// The live page of the staff stands beside the landing page since VD-913; its files hold no data.
test("Q preview preserves the API path and limits static output to the landing page", () => {
  // Ruling 56: PIN work has machines of its own. The rules stand from the longest path to the shortest.
  check("ingress", {
    rules: [
      {
        match: { path: { prefix: "/api/v1/auth" } },
        component: { name: "sign-in", preserve_path_prefix: true },
      },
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
      environment_slug: "node-js",
      build_command: "node apps/web/build.ts",
      output_dir: "apps/web/dist",
      envs: [{ key: "WATCHER_ORIGIN", scope: "BUILD_TIME" }],
    },
  ]);
  assert.ok(lstatSync("apps/web/public").isDirectory());
  assert.deepEqual(readdirSync("apps/web/public").sort(), ["index.html", "staff"]);
  assert.ok(lstatSync("apps/web/public/index.html").isFile());
  const html = readFileSync("apps/web/public/index.html", "utf8");
  assert.match(html, /<title>Tribe/);
  assert.doesNotMatch(html, /<script|<form|<iframe|\b(?:src|href)=/i);
});

const secret = (/** @type {string} */ key) => ({ key, scope: "RUN_TIME", type: "SECRET" });
const plain = (/** @type {string} */ key, /** @type {string} */ value) => ({
  key,
  scope: "RUN_TIME",
  value,
});
// Boot refuses each placeholder, so a deploy without the measured hop count or a supplier never serves.
const sms = plain("SMS_PROVIDER", "REPLACE_SMS_PROVIDER");
const open = (/** @type {string} */ key) => ({ key, scope: "RUN_TIME" });
const store = [
  ...["STORE_ENDPOINT", "STORE_REGION", "STORE_BUCKET"].map(open),
  ...["STORE_KEY_ID", "STORE_SECRET"].map(secret),
];
const edge = ["EDGE_SUPPLIER", "EDGE_BASE_URL"].map(open);
const sealed = [
  "EDGE_SIGNING_KEY",
  "VIEWER_TICKET_KEYS",
  "SAFETY_KEY",
  "WATCHER_KEY",
  "GRIEVANCE_NAME",
  "GRIEVANCE_EMAIL",
  "GRIEVANCE_PHONE",
  "GRIEVANCE_ADDRESS",
].map(secret);

test("Q preview runs the same API twice, two machines for pages and two for PIN work, each with readiness and liveness", () => {
  const program = {
    ...runtime,
    instance_size_slug: "apps-s-1vcpu-1gb",
    instance_count: 2,
    build_command: "npm run build:preview --workspace @tribe/api",
    run_command: "node apps/api/dist-prod/src/main.js",
    http_port: 8002,
    health_check: { http_path: "/api/health/machine", timeout_seconds: 3 },
    liveness_health_check: { port: 8002 },
    termination: { grace_period_seconds: 30 },
  };
  const envs = [
    plain("HOST", "0.0.0.0"),
    ca,
    plain("TRUST_PROXY_HOPS", "REPLACE_PROXY_HOPS"),
    plain("LOG_SAMPLE", "100"),
    sms,
    ...["DATABASE_URL", "ACCESS_TOKEN_KEYS", "AUTH_PEPPER"].map(secret),
  ];
  const review = ["REVIEW_PHONE", "REVIEW_CODE"].map(secret);
  check("services", [
    {
      name: "api",
      ...program,
      envs: [...envs, ...store, ...edge, open("EDGE_KEY_ID"), ...sealed],
    },
    { name: "sign-in", ...program, envs: [...envs, ...review] },
  ]);
});

test("Q preview runs quick work and video work on machines of their own", () => {
  const worker = {
    ...runtime,
    build_command: "npx tsc -b apps/worker",
    run_command: "node apps/worker/dist/src/main.js",
    termination: { grace_period_seconds: 30 },
  };
  check("workers", [
    {
      name: "quick-worker",
      ...worker,
      instance_size_slug: "apps-s-1vcpu-1gb",
      instance_count: 2,
      envs: [
        plain("WORKER_ROLE", "quick"),
        ca,
        sms,
        plain("SMS_URL", "REPLACE_SMS_URL"),
        secret("SMS_API_KEY"),
        secret("DATABASE_URL"),
        secret("AUTH_PEPPER"),
        ...store,
        ...edge,
        ...["EDGE_PURGE_TARGET", "EDGE_PURGE_KEY_ID"].map(open),
        secret("EDGE_PURGE_SECRET"),
        ...["DATABASE_ROOM_GB", "WATCHER_URL"].map(open),
        secret("WATCHER_KEY"),
      ],
    },
    {
      name: "media-worker",
      ...worker,
      instance_size_slug: "apps-d-4vcpu-8gb",
      envs: [plain("WORKER_ROLE", "media"), ca, secret("DATABASE_URL"), ...store],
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
