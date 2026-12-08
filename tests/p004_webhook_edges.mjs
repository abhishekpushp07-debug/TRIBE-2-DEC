import { createHmac } from "node:crypto";
const S = process.env.PROBE_SECRET; const sign = (raw, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac("sha256", S).update(`${t}.${raw}`).digest("hex")}`;
const hook = async (raw) => { const r = await fetch("http://127.0.0.1:4711/api/_probe/webhooks/probe", { method: "POST", headers: { "content-type": "application/json", "x-probe-signature": sign(raw) }, body: raw }); return `${r.status} ${r.headers.get("retry-after")} ${(await r.text()).slice(0, 70)}`; };
console.log("long event_id", await hook(JSON.stringify({ event_id: "TEST_" + "x".repeat(200), merchant: "m-1" })));
console.log("empty event_id", await hook(JSON.stringify({ event_id: "", merchant: "m-1" })));
const ev = "TEST_rev_" + Date.now();
console.log(await hook(JSON.stringify({ event_id: ev, merchant: "m-1", a: 1 })));
for (let i = 0; i < 3; i++) console.log("mismatch repeat", await hook(JSON.stringify({ event_id: ev, merchant: "m-1", a: 2 })));
console.log("ev", ev);
