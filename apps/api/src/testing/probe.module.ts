// TEST-ONLY module (P002 H, J, M, N): mounted only when API_ENABLE_TEST_PROBE=1, and excluded from the production
// build (tsconfig.prod.json excludes src/testing). It is never listed in the OpenAPI contract.
import { Body, Controller, Get, INestApplication, Module, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { ProbeInput, validate } from "@tribe/validators";
import { rateKeys } from "../http";
import { log } from "../log";
import { sendProblem } from "../problem";
export const probeApp: { app?: INestApplication } = {};
@Controller("api/_probe")
class ProbeController {
  @Post("validate") check(@Body() b: unknown, @Res() res: Response): void {
    const r = validate(ProbeInput, b);
    if (!r.ok) return sendProblem(res, "VALIDATION_FAILED", { issues: r.issues });
    res.status(200).json({ ok: true });
  }
  @Get("slow") async slow(@Query("ms") ms: string): Promise<{ ok: true }> { await new Promise((r) => setTimeout(r, Math.min(Number(ms) || 0, 5000))); return { ok: true }; }
  @Get("log") note(@Query("note") note: string): { ok: true } { log("probe_note", { note }); return { ok: true }; }
  @Get("stats") stats(): { rate_keys: number } { return { rate_keys: rateKeys.size }; }
  @Get("routes") routes(): { routes: string[] } {
    const router = probeApp.app?.getHttpAdapter().getInstance().router as { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
    return { routes: router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route!.methods).filter((m) => m !== "_all").map((m) => `${m.toUpperCase()} ${l.route!.path}`)) };
  }
}
@Module({ controllers: [ProbeController] })
export class ProbeModule {}
