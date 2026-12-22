// Separate test entry. Excluded from the deployable build.
import "reflect-metadata";
import { HttpAdapterHost } from "@nestjs/core";
import { AppModule } from "../app.module";
import { start } from "../main";
import { Body, Controller, Get, Headers, Module, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { type ErrorCode, systemClock } from "@tribe/policy";
import { ContextRefused, db, resolveContext, withActor, withoutActor } from "../db";
import { answer, command, enqueue } from "../commands";
import { receive } from "../receipts/intake";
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
const webhookSecret = process.env.PROBE_WEBHOOK_SECRET || "";
const merchant = process.env.PROBE_MERCHANT || "probe-merchant";
const clock = systemClock;
function ctxOf(h: Record<string, string | undefined>) { return resolveContext({ actorId: h["x-probe-actor"], sessionEpoch: Number(h["x-probe-epoch"] ?? "1") }); }
// A short-lived signed link, derived fresh on every response and never stored.
const link = (id: string) => { const exp = Math.floor(clock.now().getTime() / 1000) + 300; return `https://media.invalid/n/${id}?exp=${exp}&sig=${createHmac("sha256", "probe-link").update(`${id}.${exp}`).digest("hex").slice(0, 16)}`; };
@Controller("api/_probe")
class CommandProbeController {
  // Only sign-in may open an epoch (0010), so the account service names the actor.
  @Post("actors") async actor(@Res() res: Response): Promise<void> {
    const actorId = (await db().query("select account_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)", [randomUUID(), randomBytes(32)])).rows[0].account_id;
    await withActor(db(), resolveContext({ actorId, sessionEpoch: 1 }), (c) => c.query("insert into _spine_probe.accounts (id) values ($1)", [actorId]));
    res.status(201).json({ actorId });
  }
  @Post("commands/notes") async note(@Headers() h: Record<string, string>, @Body() b: { body?: unknown }, @Res() res: Response): Promise<void> {
    let ctx; try { ctx = ctxOf(h); } catch { return sendProblem(res, "NOT_AUTHENTICATED"); }
    const key = h["idempotency-key"]; if (!key || !/^[A-Za-z0-9_-]{8,128}$/.test(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    if (typeof b?.body !== "string" || b.body.length > 500) return sendProblem(res, "VALIDATION_FAILED", { issues: [{ path: "body", code: "invalid" }] });
    const started = Date.now(); const hold = Math.min(Number(h["x-probe-hold-ms"] ?? 0), 3000);  // barrier evidence (E)
    let txid = "";
    const out = await command(ctx, { operation: "probe.note.create", key, body: b }, {
      effect: async (c) => {
        txid = (await c.query("select txid_current()::text t")).rows[0].t; if (hold) await new Promise((r) => setTimeout(r, hold));
        const id = (await c.query("insert into _spine_probe.notes (owner_id, body) values ($1, $2) returning id", [ctx.actorId, b.body])).rows[0].id;
        await enqueue(c, { topic: "probe.deliver", opKey: `note:${id}`, actorId: ctx.actorId, subjectId: id });
        if (h["x-probe-fail-after-effect"] === "1") throw new Error("planned failure after the effect and the outbox write");
        return { status: 201, ref: { id } };
      },
      render: async (c, { id }) => (await c.query("select 1 from _spine_probe.notes where id = $1", [id])).rowCount ? { noteId: id, link: link(String(id)) } : null,
    }).catch((e) => { if (/planned failure/.test(String(e))) return null; throw e; });
    if (!out) return sendProblem(res, "INTERNAL");
    if (out.status === 401) return sendProblem(res, "NOT_AUTHENTICATED");
    res.setHeader("x-probe-started", String(started)); res.setHeader("x-probe-committed", String(Date.now())); res.setHeader("x-probe-txid", txid);
    res.setHeader("idempotent-replayed", String(out.replayed)); answer(res, out);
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
    const raw = (req as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.alloc(0);
    let refusal: ErrorCode = "SIGNATURE_INVALID";
    const source = { channel, merchant,
      authenticate: (bytes: Uint8Array, signature: string) => channel === "probe" && verifyProbe(webhookSecret, signature, Buffer.from(bytes), clock.now()),
      // Reached only with a good signature. A malformed event of this merchant is permanent: 400, so the provider stops retrying it.
      decode: (body: unknown) => { const ev = body as Record<string, unknown>; if (ev.merchant === merchant) refusal = "VALIDATION_FAILED"; return { eventId: ev.event_id, merchant: ev.merchant, kind: "probe.event", ref: ev.event_id }; },
    };
    const project = async (c: PoolClient, e: { channel: string; merchant: string; eventId: string }): Promise<void> => {
      await c.query("select set_config('try.channel', $1, true)", [e.channel]);  // the outbox takes an actorless row from a verified channel only (0003)
      await enqueue(c, { topic: "probe.event", opKey: `inbox:${e.channel}:${e.merchant}:${e.eventId}` });
    };
    const out = await receive({ pool: db(), withoutActor }, { source, project }, { bytes: raw, signature: String(req.headers["x-probe-signature"]) });
    if (out.status === 400) return sendProblem(res, refusal);
    if (out.status === 503) return sendProblem(res, "INTAKE_UNAVAILABLE", {}, { "retry-after": "5" });
    res.status(200).json({ result: out.result });
  }
}
@Module({ imports: [AppModule], controllers: [ProbeController, CommandProbeController] })
export class ProbeModule {}

if (require.main === module) start(ProbeModule, (_req, _res, next) => next(), rateLimit(limits));
