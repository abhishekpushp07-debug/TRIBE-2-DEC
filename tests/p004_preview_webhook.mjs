// P004 JRN-1310 via the public preview URL (merchant probe-merchant, test-double secret from /app/.run/probe-webhook.secret).
import { createHmac } from "node:crypto"; import { readFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync("/app/mobile/.env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));
const BASE = env.EXPO_PUBLIC_BACKEND_URL.replace(/\/$/, ""); const S = readFileSync("/app/.run/probe-webhook.secret", "utf8").trim();
const sign = (raw, t = Math.floor(Date.now() / 1000), sec = S) => `t=${t},v1=${createHmac("sha256", sec).update(`${t}.${raw}`).digest("hex")}`;
const hook = async (raw, sig) => { const r = await fetch(`${BASE}/api/_probe/webhooks/probe`, { method: "POST", headers: { "content-type": "application/json", ...(sig ? { "x-probe-signature": sig } : {}) }, body: raw }); return `${r.status} ${(await r.text()).slice(0, 60)}`; };
const ev = `TEST_t1_prev_${Date.now()}`; const raw = JSON.stringify({ event_id: ev, merchant: "probe-merchant", n: 1 }); const raw2 = JSON.stringify({ event_id: ev, merchant: "probe-merchant", n: 2 });
console.log("health", (await fetch(`${BASE}/api/health`)).status, await (await fetch(`${BASE}/api/health`)).text());
console.log("valid", await hook(raw, sign(raw)));
console.log("same-digest", await hook(raw, sign(raw)));
console.log("diff-digest", await hook(raw2, sign(raw2)));
console.log("forged-secret", await hook(raw, sign(raw, undefined, "nope")));
console.log("unsigned", await hook(raw));
console.log("stale-ts", await hook(raw, sign(raw, Math.floor(Date.now() / 1000) - 3600)));
const rawM = JSON.stringify({ event_id: ev + "m", merchant: "m-1" }); console.log("wrong-merchant", await hook(rawM, sign(rawM)));
console.log("event", ev);
