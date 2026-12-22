// The Tribe API (P002). Boot order: config (fail fast) → guards → routes → listen; SIGTERM drains (M).
import "reflect-metadata";
import type { RequestHandler } from "express";
import type { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { loadConfig, proxyTrust, systemClock } from "@tribe/policy";
import { openStore } from "@tribe/store";
import { AppModule } from "./app.module";
import { closeDb, db } from "./db";
import { uploadSweep } from "./drama/uploads/sweep";
import { ProblemFilter } from "./filter";
import { body, correlation, drain, headers, rateLimit, refuseReservedIdentity, state } from "./http";
import { bootFailure, log } from "./log";
import { startMaintenance } from "./maintenance/loop";
import { sessions } from "./session";

const SHUTDOWN_GRACE_MS = 10_000;
// Public answers are the same for everyone and kept at the edge, so they never look at identity (plan 07, VD-104).
const PUBLIC = "/api/v1/public/";

async function listen(root: Type, ingress: RequestHandler, limiter: RequestHandler): Promise<void> {
  const cfg = loadConfig("api");
  const trust = proxyTrust(cfg.TRUST_PROXY_HOPS);
  const pool = db(cfg.DATABASE_URL, cfg.CA_CERT);
  const identify = sessions(() => db());
  const identity: RequestHandler = (req, res, next) => (req.path.startsWith(PUBLIC) ? next() : identify(req, res, next));
  const app = await NestFactory.create<NestExpressApplication>(root, { bodyParser: false, logger: false });
  app.set("trust proxy", trust);
  app.disable("x-powered-by");
  app.use(correlation, drain, ingress, headers(cfg), identity, limiter, body);  // the limiter keys on the resolved session (P007)
  app.useGlobalFilters(new ProblemFilter());
  await app.listen(Number(cfg.PORT), cfg.HOST);
  log("listening", { port: Number(cfg.PORT) });
  const store = openStore(cfg);
  const recoveries = store ? [uploadSweep(pool, store)] : [];
  const maintenance = root === AppModule
    ? startMaintenance(pool, { now: () => systemClock.now().getTime(), report: log, recoveries })
    : undefined;
  const stop = async (): Promise<void> => {
    if (state.draining) return;
    maintenance?.stop();
    state.draining = true; log("draining", { inflight: state.inflight });
    const until = systemClock.now().getTime() + SHUTDOWN_GRACE_MS;
    await new Promise((r) => setTimeout(r, 100));
    while ((state.inflight > 0 || maintenance?.busy) && systemClock.now().getTime() < until) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 300)); // late arrivals still get the 503 with Retry-After
    await app.close(); await closeDb(); log("stopped", {}); process.exit(0);
  };
  process.on("SIGTERM", () => void stop()); process.on("SIGINT", () => void stop());
}

export function start(root: Type, ingress: RequestHandler, limiter: RequestHandler = rateLimit()): void {
  void listen(root, ingress, limiter).catch((e) => { bootFailure(e); process.exit(1); });
}

if (require.main === module) start(AppModule, refuseReservedIdentity);
