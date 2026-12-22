// The Tribe API (P002). Boot order: config (fail fast) → guards → routes → listen; SIGTERM drains (M).
import "reflect-metadata";
import type { RequestHandler } from "express";
import type { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { isLoopback, loadConfig, proxyTrust, systemClock, whole } from "@tribe/policy";
import { openStore } from "@tribe/store";
import { accessKeys, EndedSessions } from "./access/api";
import { AppModule } from "./app.module";
import { closeDb, db, watchPool, studioDb } from "./db";
import { countCalls, startCalls } from "./drama/ops/calls";
import { openPasses } from "./drama/ops/pass";
import { hearStops } from "./drama/edge";
import { openPlay } from "./drama/playback/play";
import { uploadSweep } from "./drama/uploads/sweep";
import { openTickets } from "./drama/watch/ticket";
import { ProblemFilter } from "./filter";
import { watchDatabase } from "./health.controller";
import { accountLimit, addressLimit, body, correlation, drain, headers, isPublic, refuseReservedIdentity, requestLimits, state } from "./http";
import { sessionCheck, signInSettings } from "./identity/api";
import { bootFailure, log } from "./log";
import { startMaintenance } from "./maintenance/loop";
import { creatorsAreLive, openIdentity, sessions } from "./session";

// The host gives 30 seconds between SIGTERM and SIGKILL (.do/app.yaml).
const SHUTDOWN_GRACE_MS = 20_000;
const HOUR_MS = 3_600_000;
const SWEEP_BATCH = 500;  // of app.sweep_sign_in: this many removed means there is more
const cfg = loadConfig("api");

async function listen(root: Type, ingress: RequestHandler, limits: ReturnType<typeof requestLimits>): Promise<void> {
  const trust = proxyTrust(cfg.TRUST_PROXY_HOPS, cfg.HOST);
  const sample = whole(cfg, "LOG_SAMPLE");
  signInSettings(cfg, isLoopback(cfg.HOST));
  openPlay(cfg);
  openTickets(cfg.VIEWER_TICKET_KEYS);
  openPasses(cfg.WATCHER_KEY);
  const keys = accessKeys(cfg.ACCESS_TOKEN_KEYS, isLoopback(cfg.HOST));
  const own = watchPool(cfg.DATABASE_URL, cfg.CA_CERT);
  const ended = new EndedSessions(own, () => log("ended_list_stale", { overSeconds: 5 }));
  const identify = openIdentity(sessions(() => db(), keys, ended, sessionCheck(cfg, isLoopback(cfg.HOST))));
  const identity: RequestHandler = (req, res, next) => (isPublic(req) ? next() : identify(req, res, next));
  const waits = { connectionTimeoutMillis: whole(cfg, "DB_CONNECT_TIMEOUT_MS"), query_timeout: whole(cfg, "DB_QUERY_TIMEOUT_MS"),
    idleTimeoutMillis: whole(cfg, "DB_IDLE_TIMEOUT_MS") };
  const pool = db(cfg.DATABASE_URL, cfg.CA_CERT, { max: whole(cfg, "DB_POOL_MAX"), ...waits });
  studioDb(cfg.DATABASE_URL, cfg.CA_CERT, { max: whole(cfg, "DB_STUDIO_POOL_MAX"), ...waits });
  const stopWatching = await watchDatabase(own);
  await ended.start();
  const app = await NestFactory.create<NestExpressApplication>(root, { bodyParser: false, logger: false });
  app.set("trust proxy", trust);
  app.disable("x-powered-by");
  // The address limit stands before identity, because an opaque bearer costs a database lookup.
  app.use(correlation(sample, limits.lines), countCalls, drain, ingress, headers(cfg), addressLimit(limits), identity, accountLimit(limits), creatorsAreLive, body);
  app.useGlobalFilters(new ProblemFilter());
  await app.listen(Number(cfg.PORT), cfg.HOST);
  log("listening", { port: Number(cfg.PORT) });
  const stopCalls = startCalls(pool);
  const store = openStore(cfg);
  if (store) hearStops(store);
  const recoveries = store ? [uploadSweep(pool, store)] : [];
  const maintenance = root === AppModule
    ? startMaintenance(pool, { now: () => systemClock.now().getTime(), report: log, recoveries })
    : undefined;
  const sweep = async (): Promise<void> => {
    let removed = SWEEP_BATCH;
    while (removed === SWEEP_BATCH && !state.draining) removed = (await pool.query("select app.sweep_sign_in() as removed")).rows[0].removed;
  };
  setInterval(() => void sweep().catch(() => log("maintenance_failed", { task: "sign_in" })), HOUR_MS).unref();
  const stop = async (): Promise<void> => {
    if (state.draining) return;
    maintenance?.stop(); stopCalls();
    state.draining = true; log("draining", { inflight: state.inflight });
    const until = systemClock.now().getTime() + SHUTDOWN_GRACE_MS;
    await new Promise((r) => setTimeout(r, 100));
    while ((state.inflight > 0 || maintenance?.busy) && systemClock.now().getTime() < until) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 300)); // late arrivals still get the 503 with Retry-After
    await app.close(); stopWatching(); ended.stop(); await own.end().catch(() => {}); await closeDb(); log("stopped", {}); process.exit(0);
  };
  process.on("SIGTERM", () => void stop()); process.on("SIGINT", () => void stop());
}

export function start(root: Type, ingress: RequestHandler, limits = () => requestLimits(cfg)): void {
  void (async () => listen(root, ingress, limits()))().catch((e) => { bootFailure(e); process.exit(1); });
}

if (require.main === module) start(AppModule, refuseReservedIdentity);
