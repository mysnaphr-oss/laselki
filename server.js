// سيرفر محلي لاتصال لاسلكي: يشتغل من غير إنترنت. التشغيل: node server.js
const http = require("http"), https = require("https"), fs = require("fs"), path = require("path"), os = require("os");
const clients = new Map();
const bridge = `(() => {
  const id = Math.random().toString(36).slice(2);
  const bus = { onmessage: null, postMessage: (d) => fetch("/send?id=" + id, { method: "POST", body: JSON.stringify(d) }).catch(() => {}) };
  new EventSource("/events?id=" + id).onmessage = (e) => bus.onmessage && bus.onmessage({ data: JSON.parse(e.data) });
  return bus;
})()`;
const types = { ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
function handle(req, res) {
  const u = new URL(req.url, "http://x"), id = u.searchParams.get("id");
  if (u.pathname === "/events") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    res.write("\n"); clients.set(id, res);
    return req.on("close", () => clients.delete(id));
  }
  if (u.pathname === "/send" && req.method === "POST") {
    const parts = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 5e6) req.destroy(); else parts.push(c); });
    return req.on("end", () => {
      try {
        const msg = JSON.stringify(JSON.parse(Buffer.concat(parts).toString()));
        for (const [k, r] of clients) if (k !== id) r.write("data: " + msg + "\n\n");
        res.end("ok");
      } catch { res.writeHead(400); res.end(); }
    });
  }
  const name = u.pathname === "/" ? "index.html" : path.basename(u.pathname);
  const ok = name === "index.html" || ["icon.svg", "icon-192.png", "icon-512.png", "manifest.webmanifest"].includes(name);
  if (!ok || !fs.existsSync(path.join(__dirname, name))) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(path.join(__dirname, name));
  if (name === "index.html") body = body.toString().replace('new BroadcastChannel("ittisal_laselki_v9")', () => bridge);
  res.writeHead(200, { "Content-Type": types[path.extname(name)] || "text/html; charset=utf-8" });
  res.end(body);
}
const file = (f) => path.join(__dirname, f);
const secure = fs.existsSync(file("key.pem")) && fs.existsSync(file("cert.pem"));
const server = secure ? https.createServer({ key: fs.readFileSync(file("key.pem")), cert: fs.readFileSync(file("cert.pem")) }, handle) : http.createServer(handle);
server.listen(8443, () => {
  const ips = Object.values(os.networkInterfaces() || {}).flat().filter((i) => i && i.family === "IPv4" && !i.internal);
  console.log("افتح من أي موبايل على نفس الشبكة:");
  for (const i of ips) console.log(`${secure ? "https" : "http"}://${i.address}:8443`);
  if (!secure) console.log("تنبيه: الميكروفون مش هيشتغل من غير key.pem و cert.pem");
});
