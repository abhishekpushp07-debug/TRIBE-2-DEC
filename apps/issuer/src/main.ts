// TEST-DOUBLE(provider=oidc-issuer, paid=no) — D-149: a local OpenID Connect issuer for dev and preview only.
// Authorization code flow with PKCE S256. Codes are one-time and short-lived; id_tokens are HS256 JWTs signed with a
// test secret shared with the API. It refuses to start in a production build. Every path lives under /api/_issuer so
// the preview's /api ingress reaches it through the shim.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

if (process.env.NODE_ENV === "production" || process.env.TRY_ENV === "production") {
  console.error(JSON.stringify({ msg: "issuer_double_refused", reason: "production build" }));
  process.exit(78);
}
const PORT = Number(process.env.ISSUER_PORT ?? "8003");
const ISS = process.env.ISSUER_ID ?? "";
const PUBLIC = process.env.ISSUER_PUBLIC_URL ?? "";
const SECRET = process.env.ISSUER_SIGNING_SECRET ?? "";
if (!ISS || !PUBLIC || !SECRET) { console.error(JSON.stringify({ msg: "config_missing", keys: ["ISSUER_ID", "ISSUER_PUBLIC_URL", "ISSUER_SIGNING_SECRET"].filter((k) => !process.env[k]) })); process.exit(78); }
const PREFIX = "/api/_issuer";
const CODE_TTL_MS = 120_000;

type Grant = { clientId: string; redirectUri: string; challenge: string; nonce: string; sub: string; email: string; verdict: string; verdictAt: number; forge: boolean; exp: number };
const codes = new Map<string, Grant>();
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") || "person";
function jwt(claims: Record<string, unknown>, key: string): string {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })); const body = b64(JSON.stringify(claims));
  return `${head}.${body}.${b64(createHmac("sha256", key).update(`${head}.${body}`).digest())}`;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function send(res: ServerResponse, status: number, type: string, body: string, extra: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra }); res.end(body);
}
const json = (res: ServerResponse, status: number, v: unknown) => send(res, status, "application/json", JSON.stringify(v));

function issue(q: URLSearchParams): string {
  const name = q.get("name") || q.get("login_hint") || "Tara";
  const sub = q.get("subject") || `sub-${createHash("sha256").update(slug(name)).digest("hex").slice(0, 24)}`;
  const code = b64(randomBytes(24));
  codes.set(code, { clientId: q.get("client_id") ?? "", redirectUri: q.get("redirect_uri") ?? "", challenge: q.get("code_challenge") ?? "", nonce: q.get("nonce") ?? "",
    sub, email: q.get("email") || `${slug(name)}@campus.test`, verdict: q.get("age") === "minor" ? "minor" : q.get("age") === "pending" ? "pending" : "adult",
    verdictAt: Math.floor(Date.now() / 1000) + Number(q.get("verdict_offset_s") ?? "0"), forge: q.get("forge") === "1", exp: Date.now() + CODE_TTL_MS });
  return code;
}
function back(redirectUri: string, params: Record<string, string>): string {
  return `${redirectUri}${redirectUri.includes("?") ? "&" : "?"}${new URLSearchParams(params)}`;
}
function page(q: URLSearchParams): string {
  const hidden = [...q.entries()].filter(([k]) => !["name", "age", "decision", "auto"].includes(k)).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test sign-in</title>
<style>body{font-family:system-ui,sans-serif;background:#F6F3EE;color:#1F2A24;margin:0;padding:32px 20px}main{max-width:420px;margin:auto}
h1{font-size:22px}p{color:#5B655F}label{display:block;margin:16px 0 6px;font-weight:600}input[type=text]{width:100%;box-sizing:border-box;padding:14px;border:1px solid #CFC8BC;border-radius:12px;font-size:16px}
.row{display:flex;gap:12px;margin-top:24px}button{flex:1;min-height:48px;border-radius:12px;font-size:16px;border:0}
.go{background:#1F5C4A;color:#fff}.no{background:#E9E3D8;color:#1F2A24}</style></head><body><main>
<p>Preview only · test issuer</p><h1>Sign in to Tribe</h1><p>This page stands in for the real sign-in provider. No password is needed.</p>
<form method="get" action="${PREFIX}/authorize/decide">${hidden}
<label for="name">Your name</label><input id="name" type="text" name="name" value="${esc(q.get("login_hint") ?? "Tara")}" data-testid="issuer-name-input">
<label><input type="checkbox" name="age" value="minor" data-testid="issuer-minor-checkbox"> I am under 18</label>
<div class="row"><button class="no" name="decision" value="deny" data-testid="issuer-deny-button">Cancel</button>
<button class="go" name="decision" value="allow" data-testid="issuer-continue-button">Continue</button></div></form></main></body></html>`;
}
async function readBody(req: IncomingMessage): Promise<URLSearchParams> {
  let raw = ""; for await (const c of req) { raw += c; if (raw.length > 8192) break; }
  if (String(req.headers["content-type"] ?? "").includes("application/json")) { try { return new URLSearchParams(JSON.parse(raw) as Record<string, string>); } catch { return new URLSearchParams(); } }
  return new URLSearchParams(raw);
}

const server = createServer((req, res) => {
  void (async () => {
    const url = new URL(req.url ?? "/", "http://issuer.local");
    const path = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : null;
    if (path === null) return json(res, 404, { error: "not_found" });
    const q = url.searchParams;
    if (path === "/health") return json(res, 200, { ok: true });
    if (path === "/.well-known/openid-configuration") return json(res, 200, { issuer: ISS, authorization_endpoint: `${PUBLIC}/authorize`, token_endpoint: `${PUBLIC}/token`,
      response_types_supported: ["code"], code_challenge_methods_supported: ["S256"], id_token_signing_alg_values_supported: ["HS256"] });
    if (path === "/authorize" || path === "/authorize/decide") {
      if (q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" || !q.get("code_challenge") || !q.get("state") || !q.get("nonce") || !q.get("redirect_uri"))
        return send(res, 400, "text/plain", "invalid_request");
      const redirectUri = q.get("redirect_uri")!;
      if (path === "/authorize" && q.get("auto") !== "1") return send(res, 200, "text/html; charset=utf-8", page(q));
      if (q.get("decision") === "deny") return send(res, 302, "text/plain", "", { location: back(redirectUri, { error: "access_denied", state: q.get("state")! }) });
      return send(res, 302, "text/plain", "", { location: back(redirectUri, { code: issue(q), state: q.get("state")! }) });
    }
    if (path === "/token" && req.method === "POST") {
      const b = await readBody(req); const code = b.get("code") ?? ""; const g = codes.get(code); codes.delete(code);  // one-time, even on failure
      if (!g || g.exp < Date.now() || g.clientId !== b.get("client_id") || g.redirectUri !== b.get("redirect_uri")) return json(res, 400, { error: "invalid_grant" });
      if (b64(createHash("sha256").update(b.get("code_verifier") ?? "").digest()) !== g.challenge) return json(res, 400, { error: "invalid_grant" });
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: ISS, sub: g.sub, aud: g.clientId, nonce: g.nonce, email: g.email, age_verdict: g.verdict, verdict_at: g.verdictAt, iat: now, exp: now + 300 };
      return json(res, 200, { token_type: "Bearer", id_token: jwt(claims, g.forge ? `${SECRET}-forged` : SECRET) });
    }
    return json(res, 404, { error: "not_found" });
  })().catch(() => json(res, 500, { error: "server_error" }));
});
setInterval(() => { const t = Date.now(); for (const [k, g] of codes) if (g.exp < t) codes.delete(k); }, 30_000).unref();
server.listen(PORT, "127.0.0.1", () => console.log(JSON.stringify({ msg: "listening", port: PORT, double: "oidc-issuer" })));
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => server.close(() => process.exit(0)));
