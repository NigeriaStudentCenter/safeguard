// bsoedu.org relay — runs on Azure App Service (SafeGuard, TeacherCPD). SAFEGUARD_UPSTREAM names the Worker it forwards to.
// Passes every request to the SafeGuard Worker unchanged, so networks that cannot reach workers.dev still work.
// It stores and logs nothing about requests. The user's address is passed on (signed with RELAY_SECRET) only for rate limiting.
"use strict";
const http = require("http");
const UPSTREAM = (process.env.SAFEGUARD_UPSTREAM || "https://safeguard-api.john-180.workers.dev").replace(/\/+$/, "");
const SECRET = process.env.RELAY_SECRET || "";
const MAX_BODY = 25 * 1024 * 1024;
const PASS = ["content-type", "authorization", "origin", "accept", "accept-language", "user-agent", "x-hub-signature-256", "if-none-match", "cache-control"];
const DROP_BACK = new Set(["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive", "alt-svc", "nel", "report-to", "server", "cf-ray"]);

function clientIp(req) {
  let v = (req.headers["x-client-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket.remoteAddress || "").trim();
  if (/^\[/.test(v)) v = v.slice(1, v.indexOf("]"));            // [ipv6]:port
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(v)) v = v.split(":")[0]; // ipv4:port
  return v.replace(/^::ffff:/, "");
}

http.createServer((req, res) => {
  if (req.url === "/relay-health") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ ok: true, secret: !!SECRET })); }
  const chunks = []; let size = 0, done = false;
  const fail = (code, msg) => { if (done) return; done = true; res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify({ error: msg })); };
  req.on("data", c => { size += c.length; if (size > MAX_BODY) { fail(413, "Too large"); req.destroy(); } else chunks.push(c); });
  req.on("end", async () => {
    if (done) return;
    const headers = {};
    for (const h of PASS) if (req.headers[h]) headers[h] = req.headers[h];
    if (SECRET) { headers["x-sg-relay"] = SECRET; headers["x-sg-client-ip"] = clientIp(req); }
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 90000);
    try {
      const r = await fetch(UPSTREAM + req.url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: "manual", signal: ac.signal });
      const out = {};
      r.headers.forEach((v, k) => { if (!DROP_BACK.has(k)) out[k] = v; });
      const buf = Buffer.from(await r.arrayBuffer());
      out["content-length"] = buf.length;
      done = true; res.writeHead(r.status, out); res.end(req.method === "HEAD" ? undefined : buf);
    } catch (e) { fail(502, "SafeGuard is temporarily unreachable. If someone is in danger now, call 112."); }
    finally { clearTimeout(t); }
  });
}).listen(process.env.PORT || 8080);
