// The contract (P002 F, I): one operation per endpoint and method. packages/contracts generates the typed client from
// this document, and `contract check` compares the two.
import { Controller, Get } from "@nestjs/common";
const Problem = { $ref: "#/components/schemas/Problem" };
const problemResponse = (description: string) => ({ description, content: { "application/problem+json": { schema: Problem } } });
export const OPERATIONS = [
  { method: "get", path: "/api/health", operationId: "getHealth", summary: "Liveness with a real PostgreSQL round-trip",
    responses: { "200": { description: "Up", content: { "application/json": { schema: { type: "object", required: ["ok", "db"], additionalProperties: false, properties: { ok: { type: "boolean" }, db: { type: "boolean" } } } } } },
      "503": problemResponse("DB_UNAVAILABLE or SHUTTING_DOWN"), "429": problemResponse("RATE_LIMITED") } },
  { method: "get", path: "/api/openapi.json", operationId: "getOpenApi", summary: "This OpenAPI 3.1 document",
    responses: { "200": { description: "The contract", content: { "application/json": { schema: { type: "object" } } } }, "429": problemResponse("RATE_LIMITED") } },
] as const;
export function buildOpenApi(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const { method, path, ...op } of OPERATIONS) (paths[path] ??= {})[method] = op;
  return {
    openapi: "3.1.0", info: { title: "Tribe API", version: "0.2.0" }, servers: [{ url: "/" }], paths,
    components: { schemas: { Problem: { type: "object", required: ["type", "title", "status", "code", "correlationId"],
      properties: { type: { type: "string" }, title: { type: "string" }, status: { type: "integer" }, code: { type: "string" }, correlationId: { type: "string" },
        issues: { type: "array", items: { type: "object", required: ["path", "code"], properties: { path: { type: "string" }, code: { type: "string" } } } } } } } },
  };
}
@Controller("api")
export class OpenApiController { @Get("openapi.json") get(): Record<string, unknown> { return buildOpenApi(); } }
