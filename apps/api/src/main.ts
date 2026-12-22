// The Tribe API (P002). Boot order: config (fail fast) → guards → routes → listen; SIGTERM drains (M).
import "reflect-metadata";
import type { RequestHandler } from "express";
import type { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { isLoopback, loadConfig, proxyTrust, systemClock, whole } from "@tribe/policy";
import { accessKeys } from "./access/api";
import { AppModule } from "./app.module";
import { closeDb, db } from "./db";
import { ProblemFilter } from "./filter";
import { watchDatabase } from "./health.controller";
import { accountLimit, addressLimit, body, correlation, drain, headers, isPublic, refuseReservedIdentity, requestLimits, state } from "./http";
import { bootFailure, log } from "./log";
import { startMaintenance } from "./maintenance/loop";
import { sessions } from "./session";

const SHUTDOWN_GRACE_MS = 10_000;
const cfg = loadConfig("api");

async function listen(root: Type, ingress: RequestHandler, limits: ReturnType<typeof requestLimits>): Promise<void> {
  const trust = proxyTrust(cfg.TRUST_PROXY_HOPS, cfg.HOST);
  const sample = whole(cfg, "LOG_SAMPLE");
  const identify = sessions(() => db(), accessKeys(cfg.ACCESS_TOKEN_KEYS, isLoopback(cfg.HOST)));
  const identity: RequestHandler = (req, res, next) => (isPublic(req) ? next() : identify(req, res, next));
  const pool = db(cfg.DATABASE_URL, cfg.CA_CERT, { max: whole(cfg, "DB_POOL_MAX"), connectionTimeoutMillis: whole(cfg, "DB_CONNECT_TIMEOUT_MS"),
    query_timeout: whole(cfg, "DB_QUERY_TIMEOUT_MS"), idleTimeoutMillis: whole(cfg, "DB_IDLE_TIMEOUT_MS") });
  const stopWatching = await watchDatabase(cfg.DATABASE_URL, cfg.CA_CERT);
  const app = await NestFactory.create<NestExpressApplication>(root, { bodyParser: false, logger: false });
  app.set("trust proxy", trust);
  app.disable("x-powered-by");
  // The address limit stands before identity, because an opaque bearer costs a database lookup.
  app.use(correlation(sample), drain, ingress, headers(cfg), addressLimit(limits.address), identity, accountLimit(limits.account), body);
  app.useGlobalFilters(new ProblemFilter());
  await app.listen(Number(cfg.PORT), cfg.HOST);
  log("listening", { port: Number(cfg.PORT) });
  const maintenance = root === AppModule
    ? startMaintenance(pool, { now: () => systemClock.now().getTime(), report: log })
    : undefined;
  const stop = async (): Promise<void> => {
    if (state.draining) return;
    maintenance?.stop();
    state.draining = true; log("draining", { inflight: state.inflight });
    const until = systemClock.now().getTime() + SHUTDOWN_GRACE_MS;
    await new Promise((r) => setTimeout(r, 100));
    while ((state.inflight > 0 || maintenance?.busy) && systemClock.now().getTime() < until) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 300)); // late arrivals still get the 503 with Retry-After
    await app.close(); await stopWatching(); await closeDb(); log("stopped", {}); process.exit(0);
  };
  process.on("SIGTERM", () => void stop()); process.on("SIGINT", () => void stop());
}

export function start(root: Type, ingress: RequestHandler, limits = () => requestLimits(cfg)): void {
  void (async () => listen(root, ingress, limits()))().catch((e) => { bootFailure(e); process.exit(1); });
}

if (require.main === module) start(AppModule, refuseReservedIdentity);
