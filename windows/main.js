// نسخة ويندوز: الأجهزة على نفس الشبكة بتلاقي بعضها من غير إنترنت
const { app, BrowserWindow, ipcMain } = require("electron");
const dgram = require("dgram"), http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { SerialPort } = require("serialport");
const PORT = 41234, me = crypto.randomUUID(), peers = new Map();
let win;
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
app.whenReady().then(() => {
  const html = read("index.html")
    .replace("<head>", () => "<head><script>" + read("bus.js") + "</script>")
    .replace('new BroadcastChannel("ittisal_laselki_v9")', "window.MeshBus")
    .replace('$("sendBtn").onclick', () => `setInterval(function(){var c=0;for(var k in uData.msgs){var n=uData.msgs[k].filter(function(m){return !(String(m.audio).indexOf('data:image')===0&&Date.now()-Number(String(m.id).split('_')[1])>7200000)});if(n.length!==uData.msgs[k].length){uData.msgs[k]=n;c=1}}if(c&&me){saveUserData(uData);renderMsgs()}},30000);` + 'window.appEval=function(c){return eval(c)};window.sendImage=function(u){sendPacket({text:u.indexOf("data:audio")===0?"🎙️ رسالة صوتية":"📷 صورة",audio:u})};$("sendBtn").onclick')
    .replace("</body>", () => "<script>" + read("extra.js") + "</script></body>");
  const page = path.join(app.getPath("userData"), "app.html");
  fs.writeFileSync(page, html);
  win = new BrowserWindow({ width: 1100, height: 820, autoHideMenuBar: true, icon: path.join(__dirname, "icon.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.js") } });
  win.loadFile(page);

  const server = http.createServer((req, res) => {
    const parts = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 5e6) req.destroy(); else parts.push(c); });
    req.on("end", () => { handle(Buffer.concat(parts).toString(), true); res.end(); });
  });
  server.listen(PORT);
  const udp = dgram.createSocket({ type: "udp4", reuseAddr: true });
  udp.on("message", (m, from) => { const [tag, id] = m.toString().split(":"); if (tag === "laselki" && id !== me) peers.set(from.address, Date.now()); });
  udp.bind(PORT, () => {
    udp.setBroadcast(true);
    setInterval(() => udp.send("laselki:" + me, PORT, "255.255.255.255", () => {}), 3000);
  });
  ipcMain.on("send", (_, body) => handle(body, false));
  setInterval(openBluetooth, 5000);
});

const seen = new Set(), serial = new Map();
function handle(body, incoming) {
  let p;
  try { p = JSON.parse(body); } catch { return; }
  if (!p.id || seen.has(p.id)) return;
  seen.add(p.id);
  if (incoming) {
    if (!win.isDestroyed()) win.webContents.send("msg", body);
    if (--p.ttl <= 0) return;
  }
  const out = JSON.stringify(p);
  for (const [ip, last] of peers) {
    if (Date.now() - last > 15000) { peers.delete(ip); continue; }
    const r = http.request({ host: ip, port: PORT, method: "POST", timeout: 5000 });
    r.on("error", () => {}); r.on("timeout", () => r.destroy()); r.end(out);
  }
  for (const port of serial.values()) if (port.isOpen) port.write(out + "\n");
}

// منافذ البلوتوث "الواردة" (Incoming COM) اللي الموبايل بيتصل عليها
async function openBluetooth() {
  for (const info of await SerialPort.list()) {
    if (serial.has(info.path) || !/BTHENUM.*000000000000/i.test(info.pnpId || "")) continue;
    const port = new SerialPort({ path: info.path, baudRate: 115200 });
    serial.set(info.path, port);
    let buf = "";
    port.setEncoding("utf8");
    port.on("data", (d) => {
      const lines = (buf + d).split("\n"); buf = lines.pop();
      if (buf.length > 5e6) buf = "";
      lines.forEach((l) => handle(l, true));
    });
    port.on("error", () => serial.delete(info.path));
    port.on("close", () => serial.delete(info.path));
  }
}
app.on("window-all-closed", () => app.quit());
