// The Tribe API (P002). Boot order: config (fail fast) → guards → routes → listen; SIGTERM drains (M).
import "reflect-metadata";
import type { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { loadConfig, proxyTrust, systemClock } from "@tribe/policy";
import { AppModule } from "./app.module";
import { closeDb, db } from "./db";
import { ProblemFilter } from "./filter";
import { body, correlation, drain, headers, rateLimit, state } from "./http";
import { log } from "./log";
import { sessions } from "./session";

async function main(): Promise<void> {
  const cfg = loadConfig("api");
  const trust = proxyTrust(cfg.TRUST_PROXY_HOPS);
  db(cfg.DATABASE_URL, cfg.CA_CERT);
  const extra: Type[] = [];
  let probe: { probeApp: { app?: unknown } } | null = null;
  if (cfg.API_ENABLE_TEST_PROBE === "1") {
    const path = ["./testing", "probe.module"].join("/"); // not a literal, so the production build never includes it
    const m = (await import(path)) as { ProbeModule: Type; probeApp: { app?: unknown } };
    probe = m; extra.push(m.ProbeModule);
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(extra), { bodyParser: false, logger: false });
  app.set("trust proxy", trust);
  app.disable("x-powered-by");
  app.use(correlation, drain, headers(cfg), sessions(() => db()), rateLimit(cfg), body);  // the limiter keys on the resolved session (P007)
  app.useGlobalFilters(new ProblemFilter());
  if (probe) probe.probeApp.app = app;
  await app.listen(Number(cfg.PORT), cfg.HOST);
  log("listening", { port: Number(cfg.PORT) });
  const stop = async (): Promise<void> => {
    if (state.draining) return;
    state.draining = true; log("draining", { inflight: state.inflight });
    const until = systemClock.now().getTime() + Number(cfg.SHUTDOWN_GRACE_MS);
    await new Promise((r) => setTimeout(r, 100));
    while (state.inflight > 0 && systemClock.now().getTime() < until) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 300)); // late arrivals still get the 503 with Retry-After
    await app.close(); await closeDb(); log("stopped", {}); process.exit(0);
  };
  process.on("SIGTERM", () => void stop()); process.on("SIGINT", () => void stop());
}
void main().catch((e) => { log("boot_failed", { error: e instanceof Error ? e.message : String(e) }); process.exit(1); });
