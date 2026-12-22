// Separate test entry. Excluded from the deployable build.
import "reflect-metadata";
import { HttpAdapterHost } from "@nestjs/core";
import { AppModule } from "../app.module";
import { start } from "../main";
import { Body, Controller, Get, Headers, Module, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { createHmac } from "node:crypto";
import { loadConfig, systemClock } from "@tribe/policy";
import { ContextRefused, db, resolveContext, withActor } from "../db";
import { enqueue, intake, runCommand } from "../commands";
import { verifyProbe } from "../../test/harness";
import { ProbeInput, validate } from "@tribe/validators";
import { rateLimit, requestLimits } from "../http";
import { log } from "../log";
import { sendProblem } from "../problem";
// Only the test executable reads fixture sizes and exposes its own statistics.
const limits = requestLimits({
  account: Number(process.env.RATE_LIMIT_PER_MIN || 300),
  address: Number(process.env.RATE_LIMIT_IP_PER_MIN || 1200),
  maxKeys: Number(process.env.RATE_LIMIT_MAX_KEYS || 10000),
});
@Controller("api/_probe")
class ProbeController {
  constructor(private readonly host: HttpAdapterHost) {}
  @Post("validate") check(@Body() b: unknown, @Res() res: Response): void {
    const r = validate(ProbeInput, b);
    if (!r.ok) return sendProblem(res, "VALIDATION_FAILED", { issues: r.issues });
    res.status(200).json({ ok: true });
  }
  @Get("slow") async slow(@Query("ms") ms: string): Promise<{ ok: true }> { await new Promise((r) => setTimeout(r, Math.min(Number(ms) || 0, 5000))); return { ok: true }; }
  @Get("log") note(@Query("note") note: string): { ok: true } { log("probe_note", { note }); return { ok: true }; }
  @Get("stats") stats(): { rate_keys: number } { return { rate_keys: limits.actor.size + limits.ip.size }; }
  @Get("routes") routes(): { routes: string[] } {
    const router = this.host.httpAdapter.getInstance().router as { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
    return { routes: router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route!.methods).filter((m) => m !== "_all").map((m) => `${m.toUpperCase()} ${l.route!.path}`)) };
  }
}

// ---- P004 probe commands. TEST-ONLY identity: x-probe-actor / x-probe-epoch stand in for the session lookup of P005. ----
const cfg = loadConfig("api");
const webhookSecret = process.env.PROBE_WEBHOOK_SECRET || "";
const merchant = process.env.PROBE_MERCHANT || "probe-merchant";
const clock = systemClock;
function ctxOf(h: Record<string, string | undefined>) { return resolveContext({ actorId: h["x-probe-actor"], sessionEpoch: Number(h["x-probe-epoch"] ?? "1") }); }
// A short-lived signed link, derived fresh on every response and never stored.
const link = (id: string) => { const exp = Math.floor(clock.now().getTime() / 1000) + 300; return `https://media.invalid/n/${id}?exp=${exp}&sig=${createHmac("sha256", "probe-link").update(`${id}.${exp}`).digest("hex").slice(0, 16)}`; };
@Controller("api/_probe")
class CommandProbeController {
  @Post("actors") async actor(@Headers() h: Record<string, string>, @Res() res: Response): Promise<void> {
    try {
      const ctx = ctxOf(h);
      await withActor(db(), ctx, async (c) => {
        await c.query("insert into app.session_epochs (actor_id) values ($1) on conflict do nothing", [ctx.actorId]);
        await c.query("insert into _spine_probe.accounts (id) values ($1) on conflict do nothing", [ctx.actorId]);
      });
      res.status(201).json({ ok: true });
    } catch (e) { if (e instanceof ContextRefused) return sendProblem(res, "NOT_AUTHENTICATED"); throw e; }
  }
  @Post("commands/notes") async note(@Headers() h: Record<string, string>, @Body() b: { body?: unknown }, @Res() res: Response): Promise<void> {
    let ctx; try { ctx = ctxOf(h); } catch { return sendProblem(res, "NOT_AUTHENTICATED"); }
    const key = h["idempotency-key"]; if (!key || !/^[A-Za-z0-9_-]{8,128}$/.test(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    if (typeof b?.body !== "string" || b.body.length > 500) return sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "body", code: "invalid" }] });
    const started = Date.now(); const hold = Math.min(Number(h["x-probe-hold-ms"] ?? 0), 3000);  // barrier evidence (E)
    let txid = "";
    const out = await runCommand(db(), clock, ctx, "probe.note.create", key, b, Number(cfg.IDEMPOTENCY_TTL_HOURS), async (c) => {
      txid = (await c.query("select txid_current()::text t")).rows[0].t; if (hold) await new Promise((r) => setTimeout(r, hold));
      const id = (await c.query("insert into _spine_probe.notes (owner_id, body) values ($1, $2) returning id", [ctx.actorId, b.body])).rows[0].id;
      await enqueue(c, clock, { topic: "probe.deliver", opKey: `note:${id}`, actorId: ctx.actorId, subjectId: id });
      if (h["x-probe-fail-after-effect"] === "1") throw new Error("planned failure after the effect and the outbox write");
      return { status: 201, ref: { noteId: id } };
    }, (ref) => ({ noteId: ref.noteId, link: link(String(ref.noteId)) })).catch((e) => { if (/planned failure/.test(String(e))) return "failed" as const; throw e; });
    if (out === "failed") return sendProblem(res, "INTERNAL");
    if ("unauthenticated" in out) return sendProblem(res, "NOT_AUTHENTICATED");
    if ("conflict" in out) return sendProblem(res, "IDEMPOTENCY_CONFLICT");
    if ("pending" in out) { res.status(202).json({ pending: true }); return; }
    res.setHeader("x-probe-started", String(started)); res.setHeader("x-probe-committed", String(Date.now())); res.setHeader("x-probe-txid", txid);
    res.status(out.status).setHeader("idempotent-replayed", String(out.replayed)); res.json(out.body);
  }
  @Post("notes/:id/withdraw") async withdraw(@Headers() h: Record<string, string>, @Param("id") id: string, @Res() res: Response): Promise<void> {
    const n = await withActor(db(), ctxOf(h), (c) => c.query("update _spine_probe.notes set state = 'closed' where id = $1", [id]));
    res.status(n.rowCount ? 200 : 404).json({ withdrawn: n.rowCount === 1 });
  }
  @Post("logout-everywhere") async logout(@Headers() h: Record<string, string>, @Body() b: { actorId?: string }, @Res() res: Response): Promise<void> {
    try {
      const ctx = ctxOf(h);
      const epoch = await withActor(db(), ctx, async (c) => {
        const e = (await c.query("select app.logout_everywhere($1) e", [b?.actorId ?? ctx.actorId])).rows[0].e;
        await c.query("update _spine_probe.accounts set session_epoch = $1", [e]);  // keep the P003 probe fixture's epoch in step
        return e;
      });
      res.status(200).json({ epoch: Number(epoch) });
    } catch (e) { if (e instanceof ContextRefused || /refused/.test(String(e))) return sendProblem(res, "FORBIDDEN"); throw e; }
  }
  @Post("webhooks/:channel") async hook(@Param("channel") channel: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
    if (channel !== "probe" || !verifyProbe(webhookSecret, req.headers["x-probe-signature"] as string | undefined, raw, clock.now())) return sendProblem(res, "SIGNATURE_INVALID");
    const ev = req.body as { event_id?: unknown; merchant?: unknown };
    if (ev?.merchant !== merchant) return sendProblem(res, "SIGNATURE_INVALID");
    // A signed but malformed event is permanent: 400, so the provider stops retrying it.
    if (typeof ev.event_id !== "string" || ev.event_id.length < 1 || ev.event_id.length > 128) return sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "event_id", code: "invalid" }] });
    try { res.status(200).json({ result: await intake(db(), clock, channel, ev.merchant as string, ev.event_id, raw!, ev) }); }
    catch { sendProblem(res, "INTAKE_UNAVAILABLE", {}, { "retry-after": "5" }); }
  }
}
@Module({ imports: [AppModule], controllers: [ProbeController, CommandProbeController] })
export class ProbeModule {}

if (require.main === module) start(ProbeModule, (_req, _res, next) => next(), rateLimit(limits));
