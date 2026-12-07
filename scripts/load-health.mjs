// P002 V / Q-1101: latency of a GET under fixed concurrency. Prints one JSON line.
//   node scripts/load-health.mjs <url> <requests> <concurrency> [warm]
// warm: requests sent first (same concurrency, not measured) so every lane already holds an open TLS connection.
// The API allows 300 requests per minute per client, so callers keep each batch at or under 300 and wait for the window.
const [url, n = "250", c = "50", w = "0"] = process.argv.slice(2);
const conc = Number(c), warm = Number(w);
let total = warm;
const ms = [], status = {};
let next = 0;
async function lane() {
  while (next < total) {
    next++;
    const t = performance.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      await r.arrayBuffer();
      status[r.status] = (status[r.status] || 0) + 1;
      if (r.status === 200 && !warming) ms.push(performance.now() - t);
    } catch { status.error = (status.error || 0) + 1; }
  }
}
let warming = warm > 0;
if (warming) { await Promise.all(Array.from({ length: conc }, lane)); for (const k of Object.keys(status)) delete status[k]; }
warming = false; next = 0; total = Number(n);
await Promise.all(Array.from({ length: conc }, lane));
ms.sort((a, b) => a - b);
const q = (p) => (ms.length ? Math.round(ms[Math.min(ms.length - 1, Math.ceil((p / 100) * ms.length) - 1)]) : null);
console.log(JSON.stringify({ url: url.replace(/^https?:\/\/[^/]+/, "{host}"), requests: total, concurrency: conc, warm, status, ok_samples: ms.length, p50_ms: q(50), p95_ms: q(95), p99_ms: q(99), max_ms: q(100) }));
