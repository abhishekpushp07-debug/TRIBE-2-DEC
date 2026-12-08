// P004 test-double remote provider: records /charge calls by op_key; /status/:op returns 200 if charged.
import http from "node:http";
const calls = new Map();
const port = Number(process.argv[2] || 4790);
http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    if (req.method === "POST" && req.url === "/charge") { const op = JSON.parse(b).op_key; calls.set(op, (calls.get(op) || 0) + 1); res.end(JSON.stringify({ charge: `ch_${op}`, n: calls.get(op) })); return; }
    if (req.url.startsWith("/status/")) { const op = decodeURIComponent(req.url.slice(8)); if (calls.has(op)) { res.end(JSON.stringify({ charge: `ch_${op}`, reconciled: true })); } else { res.statusCode = 404; res.end("{}"); } return; }
    if (req.url === "/calls") { res.end(JSON.stringify(Object.fromEntries(calls))); return; }
    res.statusCode = 404; res.end();
  });
}).listen(port, "127.0.0.1", () => console.log("fake provider on", port));
