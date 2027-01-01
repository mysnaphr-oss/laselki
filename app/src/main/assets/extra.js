(() => {
  const $ = (id) => document.getElementById(id);
  const get = (k, d) => JSON.parse(localStorage.getItem(k) || "null") || d;
  const el = (tag, cls, text, click) => { const e = document.createElement(tag); if (tag === "button") e.type = "button"; e.className = cls; e.textContent = text; if (click) e.onclick = click; return e; };

  // الصور
  const pick = el("input", "", ""); pick.type = "file"; pick.accept = "image/*"; pick.style.display = "none";
  $("sendBtn").before(el("button", "icon-btn", "📷", () => pick.click()), pick);
  pick.onchange = () => {
    const f = pick.files[0]; if (!f) return; pick.value = "";
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); let side = 800, q = 0.7, out;
      do {
        const k = Math.min(1, side / Math.max(img.width, img.height));
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q); side *= 0.8; q = Math.max(0.4, q - 0.08);
      } while (out.length > 55000 && side > 200);
      window.sendImage(out);
    };
    img.src = URL.createObjectURL(f);
  };
  const fix = () => document.querySelectorAll('audio[src^="data:image/jpeg;base64,"]').forEach(a => {
    const i = new Image(); i.src = a.getAttribute("src"); i.style.cssText = "max-width:220px;border-radius:10px;display:block"; a.replaceWith(i);
  });
  new MutationObserver(fix).observe($("msgList"), { childList: true }); fix();
  ["authInstallBtn", "topInstallBtn", "settingsInstallBtn"].forEach(id => { $(id).onclick = () => Native.shareApp(); });

  // رسالة صوتية: دوسة واحدة تبدأ، وبعدين مسح أو إيقاف مؤقت أو إرسال
  let busy = false;
  async function record() {
    if (busy) return; busy = true;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { busy = false; return alert("لازم تسمح للتطبيق بالميكروفون"); }
    const rec = new MediaRecorder(stream, { audioBitsPerSecond: 16000 }), chunks = [];
    let send = false, sec = 0;
    const bar = el("div", "composer", ""); bar.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:70;justify-content:space-between;direction:ltr";
    const time = el("b", "", "🔴 0:00");
    const stop = (ok) => { send = ok; rec.stop(); };
    const pause = el("button", "icon-btn", "⏸", () => { const p = rec.state === "paused"; p ? rec.resume() : rec.pause(); pause.textContent = p ? "⏸" : "▶"; });
    const tick = setInterval(() => { if (rec.state !== "recording") return; sec++; time.textContent = "🔴 " + Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); if (sec >= 60) stop(true); }, 1000);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      clearInterval(tick); bar.remove(); stream.getTracks().forEach(t => t.stop()); busy = false;
      if (!send) return;
      const r = new FileReader(); r.onload = () => window.sendImage(r.result);
      r.readAsDataURL(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
    bar.append(el("button", "icon-btn", "🗑", () => stop(false)), time, pause, el("button", "btn", "➤ إرسال", () => stop(true)));
    document.body.append(bar); rec.start();
  }
  ["roomPttBtn", "pttBigBtn"].forEach(id => { const old = $(id), b = old.cloneNode(true); old.replaceWith(b); b.onclick = record; });
  $("pttBigBtn").textContent = "سجّل رسالة";
  $("pttStatus").textContent = "دوسة واحدة تبدأ التسجيل";

  // منع تكرار الرسائل + مزامنة القنوات
  const bus = window.MeshBus, KEY = "itt_chs_v9", handler = bus.onmessage;
  const defaults = [["c1", "القناة العامة", "433.500", "chat"], ["c2", "فريق الميدان", "433.500", "radio"], ["c3", "لاسلكي الطوارئ", "446.006", "radio"]].map(([id, name, freq, type]) => ({ id, name, freq, type, pin: "" }));
  bus.onmessage = (e) => {
    const d = e.data;
    if (d.kind === "msg") {
      const seen = get("seen_msgs", []);
      if (seen.includes(d.packet.id)) return;
      localStorage.setItem("seen_msgs", JSON.stringify(seen.concat(d.packet.id).slice(-500)));
    }
    if (d.kind !== "chs") return handler && handler(e);
    const mine = get(KEY, defaults), me = get("itt_session_v9", {}).username;
    const fresh = d.list.filter(c => !(me && c.owner === me) && !mine.some(m => m.id === c.id));
    if (!fresh.length) return;
    const value = JSON.stringify(fresh.concat(mine));
    localStorage.setItem(KEY, value);
    dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: value }));
  };
  const share = () => { const list = get(KEY, []).filter(c => c.id.startsWith("c_")); if (list.length) bus.postMessage({ kind: "chs", list }); };
  setInterval(share, 3000);
  $("createForm").addEventListener("submit", () => setTimeout(() => { const all = document.querySelector('.f-chip[data-f="ALL"]'); if (all) all.click(); share(); }, 0));

  // شرح بعد تسجيل الدخول
  const steps = [
    ["📶", "وصّل الأجهزة", "الموبايل: شغّل البلوتوث والموقع ووافق على الأذونات. الكمبيوتر: نفس الراوتر أو الهوت سبوت."],
    ["🔑", "نفس كلمة السر", "كل المجموعة بنفس كلمة سر التشفير، وكل واحد باسم مختلف. استنى «متصل: 1»."],
    ["💬", "رسايل وصور", "ادخل أي قناة واكتب، أو ابعت صورة 📷. القنوات الجديدة بتظهر للكل."],
    ["🎙️", "رسالة صوتية", "دوسة واحدة تبدأ، ⏸ توقف مؤقت، 🗑 تمسح، ➤ ترسل. تروح للشخص المختار أو للكل على القناة."],
    ["📞", "مكالمة مباشرة", "في الأندرويد دوس «اتصال» واختار الشخص، وحط الموبايل على ودنك."]
  ];
  function show() {
    let i = 0;
    const box = el("div", "modal-backdrop", ""); box.style.zIndex = 80;
    const draw = () => {
      const [icon, title, text] = steps[i], last = i === steps.length - 1;
      box.innerHTML = `<div class="modal-card" style="padding:30px 22px;gap:16px"><div style="width:96px;height:96px;margin:auto;border-radius:50%;background:var(--accent-soft);display:grid;place-items:center;font-size:46px">${icon}</div><b style="font-size:21px">${title}</b><div style="line-height:2;color:var(--muted)">${text}</div><div style="letter-spacing:6px;color:var(--accent)">${steps.map((_, n) => n === i ? "●" : "○").join("")}</div><button class="btn" type="button" style="padding:14px">${last ? "جرّب الآن" : "التالي"}</button></div>`;
      box.querySelector("button").onclick = () => { if (!last) { i++; return draw(); } localStorage.setItem("intro_done", "1"); box.remove(); };
    };
    draw(); document.body.append(box);
  }
  if (!localStorage.getItem("intro_done")) { const w = setInterval(() => { if (!$("appView").classList.contains("hidden")) { clearInterval(w); show(); } }, 500); }

  $("pagePrefs").append(el("button", "btn btn-soft", "🔑 تغيير كلمة سر التشفير", () => Native.changeKey()), el("button", "btn btn-soft", "❓ شرح التطبيق", show));
  if (Native.count) {
    const n = el("span", "badge", "");
    document.querySelector(".top-actions").prepend(n);
    setInterval(() => { const c = Native.count(); n.textContent = "متصل: " + c; n.classList.toggle("out", !c); }, 1500);
  }
  if (Native.call) {
    document.querySelector(".top-actions").prepend(el("button", "btn", "📞 اتصال", () => Native.call()));
    const keep = () => Native.save(JSON.stringify(localStorage));
    setInterval(keep, 2000); addEventListener("visibilitychange", keep);
  }
})();

// محادثة اللاسلكي المنفصلة + علامات الصح + المسح
(() => {
  if (!window.appEval) return;
  const app = window.appEval(`({ data: () => uData, me: () => me, ch: () => activeCh, target: () => selectedTargetUser, save: () => saveUserData(uData),
    setRender: (f) => { renderMsgs = f; },
    send: (u, text, chId) => { const p = activeCh; if (chId) activeCh = { id: chId }; sendPacket({ text, audio: u }); activeCh = p; renderMsgs(); },
    onSend: (f) => { const n = sendPacket; sendPacket = function (a, b) { n(b ? a : f(a), b); }; },
    hook: () => { const s = sendPacket; sendPacket = function (a, b) { const t = selectedTargetUser; if (activeCh.id !== "ptt") selectedTargetUser = null; s(a, b); selectedTargetUser = t; }; } })`);
  app.hook();
  const $ = (id) => document.getElementById(id);
  const el = (tag, css, text, click) => { const e = document.createElement(tag); e.style.cssText = css; if (text) e.textContent = text; if (click) e.onclick = click; return e; };
  const list = (ch) => app.data().msgs[ch] || [];
  const bus = window.MeshBus;

  const log = el("div", "display:flex;flex-direction:column;gap:9px;max-height:45vh;overflow-y:auto"); log.id = "pttLog";
  $("pagePtt").append(log);

  const nick = (u) => "\u2066@" + String(u || "").split("@")[0] + "\u2069";
  const parse = (t) => { const x = String(t || "").split("\u0002"); if (x.length === 3) try { return { q: JSON.parse(x[1]), body: x[2] }; } catch {} return { q: null, body: t || "" }; };
  let reply = null;
  const quote = (q) => {
    const d = el("div", "border-inline-start:4px solid #53bdeb;background:rgba(0,0,0,.22);border-radius:8px;padding:6px 10px;margin:4px 0;flex:1;min-width:190px"); d.className = "quote";
    const top = el("div", "display:flex;justify-content:space-between;gap:14px;font-size:12px"); top.append(el("b", "color:#53bdeb", q.s || q.n), el("span", "color:var(--muted)", q.n));
    d.append(top, el("div", "font-size:12.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px", q.t)); return d;
  };
  const replyBar = el("div", "display:none;gap:8px;align-items:center;padding:6px 12px;background:var(--surface)"); replyBar.id = "replyBar";
  const cancelReply = () => { reply = null; replyBar.style.display = "none"; };
  function startReply(chId, m) {
    reply = { chId, n: nick(m.senderUser), s: m.sender, t: parse(m.text).body.slice(0, 80) };
    const x = el("button", "border:0;background:none;color:var(--text);font-size:20px;cursor:pointer", "✕", cancelReply); x.type = "button";
    replyBar.textContent = ""; replyBar.append(quote(reply), x); replyBar.style.display = "flex";
    const anchor = chId === "ptt" ? log : document.querySelector("#pageRoom .composer");
    anchor.parentNode.insertBefore(replyBar, anchor);
    if (chId !== "ptt") $("msgInp")?.focus();
  }
  app.onSend((payload) => {
    if (!reply || reply.chId !== app.ch().id) return payload;
    const q = JSON.stringify({ n: reply.n, s: reply.s, t: reply.t });
    cancelReply();
    return { ...payload, text: "\u0002" + q + "\u0002" + (payload.text || "") };
  });
  function setReact(chId, id, by, emoji, name) {
    const who = list(chId).find(x => x.id === id); if (who && name) who.names = { ...who.names, [by]: name };
    const m = list(chId).find(x => x.id === id); if (!m) return;
    m.reacts = m.reacts || {}; if (emoji) m.reacts[by] = emoji; else delete m.reacts[by];
    app.save(); render();
  }
  function sheet(title, items, css) {
    const box = el("div", "z-index:85"); box.className = "modal-backdrop"; box.onclick = (e) => { if (e.target === box) box.remove(); };
    const card = el("div", "max-width:300px;gap:8px"); card.className = "modal-card";
    if (title) card.append(el("b", "font-size:19px", title));
    items.forEach(([text, style, fn]) => { const b = el("button", "border:1px solid var(--border);background:none;color:var(--text);border-radius:999px;padding:11px 16px;cursor:pointer;font-weight:700;font-size:15px;" + style, text, () => { box.remove(); if (fn) fn(); }); b.type = "button"; card.append(b); });
    if (css) card.style.cssText += css;
    box.append(card); document.body.append(box);
  }
  function remove(chId, id) {
    const d = app.data();
    d.msgs[chId] = list(chId).filter(m => m.id !== id); d.queue = (d.queue || []).filter(m => m.id !== id);
    app.save(); render();
  }
  function download(data) {
    const ext = data.startsWith("data:image") ? "jpg" : data.startsWith("data:audio/mp4") ? "m4a" : "webm";
    const name = "laselki-" + Date.now() + "." + ext;
    if (window.Native && Native.download) return Native.download(data, name);
    const a = el("a", ""); a.href = data; a.download = name; document.body.append(a); a.click(); a.remove();
  }
  function del(chId, m) {
    const items = [];
    if (m.mine) items.push(["مسح عند الجميع", "color:#f87171", () => { bus.postMessage({ kind: "del", id: m.id, chId, by: app.me().username }); remove(chId, m.id); }]);
    items.push(["مسح من عندي", "color:#22c55e", () => remove(chId, m.id)], ["إلغاء", "border-color:transparent;color:#22c55e"]);
    sheet("تمسح الرسالة؟", items);
  }
  const style = el("style", "", ".row .dots,.row .smile{opacity:0;transition:opacity .15s}.row:hover .dots,.row:hover .smile{opacity:1}@media(hover:none){.row .dots,.row .smile{opacity:.75}}.pop-item{display:flex;gap:14px;align-items:center;width:100%;border:0;background:none;color:var(--text);padding:11px 16px;font-size:15px;cursor:pointer;border-radius:10px;text-align:start}.pop-item:hover{background:var(--surface-2)}.emo{border:0;background:none;cursor:pointer;font-size:25px;padding:3px 4px;border-radius:8px}.emo:hover{background:var(--surface-2)}");
  document.head.append(style);
  const svg = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = { reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v5"/>', smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>', down: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>', chevron: '<path d="m6 9 6 6 6-6"/>' };
  const iconButton = (cls, icon, css, click) => { const b = el("button", "border:0;cursor:pointer;display:grid;place-items:center;" + css); b.type = "button"; b.className = cls; b.innerHTML = svg(ICONS[icon]); b.onclick = () => click(b); return b; };
  let closePop = () => {};
  function popup(anchor, build) {
    closePop();
    const back = el("div", "position:fixed;inset:0;z-index:84"); const box = el("div", "position:fixed;z-index:85;display:flex;flex-direction:column;gap:6px;align-items:center;max-width:calc(100vw - 16px)"); box.className = "pop";
    closePop = () => { back.remove(); box.remove(); }; back.onclick = closePop;
    build(box); document.body.append(back, box);
    const r = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + "px";
    box.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - h - 8)) + "px";
  }
  const panel = (css) => el("div", "background:var(--surface);border:1px solid var(--border);box-shadow:var(--shadow);" + css);
  function toggle(chId, m, x) {
    const by = app.me().username, next = (m.reacts || {})[by] === x ? "" : x;
    closePop(); if (next) localStorage.setItem("recent_emoji", JSON.stringify([next, ...JSON.parse(localStorage.getItem("recent_emoji") || "[]").filter(e => e !== next)].slice(0, 16))); const name = app.me().name; bus.postMessage({ kind: "react", id: m.id, chId, by, emoji: next, name }); setReact(chId, m.id, by, next, name);
  }
  const CATS = [
    ["😀", "وشوش وناس", [[0x1F600, 0x1F64F], [0x1F910, 0x1F92F], [0x1F970, 0x1F97A], [0x1F9D0, 0x1F9DF], [0x1F440, 0x1F487], [0x1F90C, 0x1F90F], [0x1F493, 0x1F49F]]],
    ["🐻", "حيوانات وطبيعة", [[0x1F400, 0x1F43F], [0x1F980, 0x1F9AE], [0x1F330, 0x1F344]]],
    ["🍔", "أكل وشرب", [[0x1F345, 0x1F37F], [0x1F950, 0x1F96F], [0x1F9C0, 0x1F9CB]]],
    ["⚽", "أنشطة", [[0x26BD, 0x26BE], [0x1F380, 0x1F3D3], [0x1F3F8, 0x1F3F9], [0x1F93A, 0x1F94F]]],
    ["🚗", "سفر وأماكن", [[0x1F680, 0x1F6FF], [0x1F3D4, 0x1F3F0], [0x1F300, 0x1F320]]],
    ["💡", "حاجات", [[0x1F488, 0x1F492], [0x1F4A0, 0x1F4FF], [0x1F9F0, 0x1F9FF]]],
    ["🔣", "رموز", [[0x2300, 0x23FF], [0x2600, 0x27BF], [0x2B00, 0x2BFF], [0x1F500, 0x1F53D], [0x1F7E0, 0x1F7EB]]]
  ];
  const WORDS = { "ضحك laugh": "😂🤣😆😅😄😁", "حب قلب love heart": "❤️😍🥰😘💕💖💔", "حزين عياط sad cry": "😢😭😞😔🥺", "غضب زعل angry": "😡😠🤬", "مفاجأة wow": "😮😲😱🤯", "تمام موافق ok like": "👍👌✅🤝", "لا رفض no": "👎❌🚫", "شكرا دعاء thanks pray": "🙏🤲", "نار fire": "🔥", "ورد flower": "🌹🌸💐", "احتفال مبروك party": "🎉🥳🎊👏", "تفكير think": "🤔🧐", "نوم sleep": "😴💤", "سلام hello": "👋🤗", "قوة strong": "💪" };
  const flags = "EG SA AE PS JO LB SY IQ KW QA BH OM YE SD LY TN DZ MA MR SO US GB FR DE IT ES PT NL BE CH SE NO RU UA TR GR IR PK IN CN JP KR ID MY BR AR MX CA AU ZA NG".split(" ").map(k => String.fromCodePoint(...[...k].map(l => 0x1F1A5 + l.charCodeAt(0))));
  const chars = (ranges) => { const out = []; ranges.forEach(([from, to]) => { for (let c = from; c <= to; c++) { const ch = String.fromCodePoint(c); if (/\p{Emoji_Presentation}/u.test(ch)) out.push(ch); } }); return out; };
  function picker(chId, m, anchor) {
    popup(anchor, (box) => {
      const wrap = panel("width:360px;max-width:calc(100vw - 16px);height:420px;max-height:calc(100vh - 16px);border-radius:16px;display:flex;flex-direction:column;overflow:hidden"); wrap.className = "library";
      const tabs = el("div", "display:flex;justify-content:space-between;padding:6px 8px;border-bottom:1px solid var(--border)");
      const search = el("input", "margin:8px;width:auto;border-radius:999px"); search.type = "search"; search.placeholder = "دوّر على تفاعل...";
      const body = el("div", "flex:1;overflow-y:auto;overflow-x:hidden;padding:0 8px 8px");
      const section = (title, items) => {
        if (!items.length) return null;
        const h = el("div", "color:var(--muted);font-size:13px;font-weight:700;padding:8px 4px", title);
        const grid = el("div", "display:grid;grid-template-columns:repeat(8,minmax(0,1fr));direction:ltr");
        items.forEach(x => { const b = emo(x, chId, m); b.style.cssText = "padding:2px 0;font-size:24px;min-width:0"; grid.append(b); });
        body.append(h, grid); return h;
      };
      const heads = [];
      const all = () => {
        body.textContent = ""; heads.length = 0;
        heads.push(section("آخر استخدام", JSON.parse(localStorage.getItem("recent_emoji") || "[]")));
        CATS.forEach(([, title, ranges]) => heads.push(section(title, chars(ranges))));
        heads.push(section("أعلام", flags));
      };
      ["🕘", ...CATS.map(c => c[0]), "🏳️"].forEach((icon, i) => { const t = el("button", "font-size:18px;padding:2px", icon, () => { search.value = ""; all(); const h = heads[i]; if (h) body.scrollTop = h.offsetTop - body.offsetTop; }); t.type = "button"; t.className = "emo tab"; tabs.append(t); });
      search.oninput = () => {
        const q = search.value.trim().toLowerCase(); if (!q) return all();
        body.textContent = "";
        const found = Object.entries(WORDS).filter(([k]) => k.includes(q)).flatMap(([, v]) => v.match(/\p{Emoji_Presentation}|❤️|✅|❌/gu) || []);
        if (!section("نتائج البحث", [...new Set(found)])) body.append(el("div", "color:var(--muted);padding:12px", "مفيش نتايج"));
      };
      wrap.append(tabs, search, body); box.append(wrap); all();
    });
  }
  const emo = (x, chId, m) => { const b = el("button", "", x, () => toggle(chId, m, x)); b.type = "button"; b.className = "emo"; return b; };
  function reactBar(chId, m, anchor) {
    const bar = panel("display:flex;border-radius:999px;padding:3px 8px");
    ["👍", "❤️", "😂", "😮", "😢", "🙏"].forEach(x => bar.append(emo(x, chId, m)));
    const more = el("button", "color:var(--text)", "＋", () => picker(chId, m, anchor));
    more.type = "button"; more.className = "emo"; bar.append(more);
    return bar;
  }
  function reactors(chId, m, anchor, only) {
    popup(anchor, (box) => {
      const wrap = panel("width:340px;max-width:calc(100vw - 16px);max-height:60vh;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:6px;overflow-y:auto"); wrap.className = "reactors";
      const all = Object.entries(m.reacts || {}), tabs = el("div", "display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--border);padding-bottom:8px");
      const tab = (text, value, fn) => { const b = el("button", "border:1px solid var(--border);border-radius:999px;padding:4px 12px;cursor:pointer;color:var(--text);background:" + (value === only ? "var(--surface-2)" : "none"), text, fn); b.type = "button"; tabs.append(b); };
      tab("＋", "+", () => picker(chId, m, anchor));
      tab("الكل " + all.length, undefined, () => reactors(chId, m, anchor));
      [...new Set(all.map(([, x]) => x))].forEach(x => tab(x + " " + all.filter(([, y]) => y === x).length, x, () => reactors(chId, m, anchor, x)));
      wrap.append(el("b", "color:var(--muted)", all.length + " تفاعل"), tabs);
      all.filter(([, x]) => !only || x === only).forEach(([user, x]) => {
        const mine = user === app.me().username, name = (m.names || {})[user] || (user === m.senderUser ? m.sender : user.split("@")[0]);
        const row = el("div", "display:flex;align-items:center;gap:10px;padding:6px 2px" + (mine ? ";cursor:pointer" : ""), "", mine ? () => toggle(chId, m, x) : null); row.className = "who";
        const avatar = el("div", "width:40px;height:40px;border-radius:50%;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font-weight:800;flex-shrink:0", [...name][0].toUpperCase());
        const info = el("div", "flex:1;min-width:0"); info.append(el("div", "font-weight:700", mine ? name + " (أنت)" : name), el("div", "font-size:12px;color:var(--muted)", nick(user) + (mine ? " • دوس للمسح" : "")));
        row.append(avatar, info, el("span", "font-size:24px", x)); wrap.append(row);
      });
      box.append(wrap);
    });
  }
  function menu(chId, m, anchor) {
    popup(anchor, (box) => {
      const card = panel("border-radius:16px;padding:6px;min-width:210px");
      const item = (label, icon, fn) => { const b = el("button", ""); b.type = "button"; b.className = "pop-item"; b.innerHTML = svg(ICONS[icon]) + "<span>" + label + "</span>"; b.onclick = fn; card.append(b); };
      item("رد", "reply", () => { closePop(); startReply(chId, m); });
      item("تفاعل", "smile", () => picker(chId, m, anchor));
      if (m.audio) item("تنزيل", "down", () => { closePop(); download(m.audio); });
      card.append(el("div", "border-top:1px solid var(--border);margin:4px 8px"));
      item("مسح", "trash", () => { closePop(); del(chId, m); });
      box.append(card);
    });
  }
  function draw(box, chId) {
    box.textContent = "";
    list(chId).forEach(m => {
      const row = el("div", ""); row.className = "row " + (m.mine ? "mine" : "other");
      const line = el("div", "display:flex;align-items:center;gap:6px;max-width:100%");
      const bubble = el("div", "min-width:170px;max-width:min(72vw,480px)"); bubble.className = "bubble";
      const head = el("div", "display:flex;justify-content:space-between;align-items:center;gap:12px");
      const meta = el("span", "", m.sender + (m.toUser ? " • خاص" : "")); meta.className = "meta";
      head.append(meta, iconButton("dots", "chevron", "background:none;color:var(--muted);padding:0", (b) => menu(chId, m, b))); bubble.append(head);
      const { q, body } = parse(m.text);
      if (q) bubble.append(quote(q));
      if (body) bubble.append(el("div", "", body));
      if (String(m.audio).startsWith("data:image/")) { const i = el("img", "max-width:100%;border-radius:10px;display:block"); i.src = m.audio; bubble.append(i); }
      else if (m.audio) { const a = el("audio", "max-width:100%"); a.controls = true; a.setAttribute("controlsList", "nodownload noplaybackrate noremoteplayback"); a.src = m.audio; a.muted = !!app.data().prefs.mute; bubble.append(a); }
      const reacts = Object.values(m.reacts || {}); let pill = null;
      if (reacts.length) { const r = el("button", "display:flex;width:fit-content;gap:3px;align-items:center;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:999px;padding:2px 9px;font-size:14px;cursor:pointer;margin:-9px 10px 0;position:relative;z-index:1;box-shadow:0 2px 6px rgba(0,0,0,.2)", [...new Set(reacts)].join("") + " " + reacts.length, () => reactors(chId, m, r)); r.type = "button"; r.className = "reacts"; pill = r; }
      if (m.mine) {
        const waiting = String(m.tag).startsWith("معلّق");
        const t = el("div", "text-align:end;font-size:13px;direction:ltr;color:" + (m.seen ? "#3b82f6" : "var(--muted)"), waiting ? "🕓" : (m.seen || m.got ? "✓✓" : "✓")); t.className = "ticks";
        bubble.append(t);
      }
      const smile = iconButton("smile", "smile", "width:30px;height:30px;border-radius:50%;background:var(--surface-2);color:var(--muted);flex-shrink:0", (b) => popup(b, (x) => x.append(reactBar(chId, m, b))));
      line.append(...(m.mine ? [smile, bubble] : [bubble, smile])); row.append(line); if (pill) row.append(pill); box.append(row);
    });
    box.scrollTop = box.scrollHeight;
  }
  function render() {
    draw($("msgList"), app.ch().id); draw(log, "ptt");
    $("qCount").textContent = (app.data().queue || []).filter(x => x.chId === app.ch().id).length;
  }
  app.setRender(render);

  const handler = bus.onmessage;
  bus.onmessage = (e) => {
    const d = e.data, me = app.me();
    if (!me) return;
    if (d.kind === "ack") {
      if (d.to !== me.username) return;
      let changed = false;
      Object.values(app.data().msgs).forEach(arr => arr.forEach(m => { if (m.mine && d.ids.includes(m.id) && !(d.seen ? m.seen : m.got)) { m.got = true; if (d.seen) m.seen = true; changed = true; } }));
      if (changed) { app.save(); render(); }
      return;
    }
    if (d.kind === "del") {
      const gone = JSON.parse(localStorage.getItem("seen_msgs") || "[]");
      localStorage.setItem("seen_msgs", JSON.stringify(gone.concat(d.id).slice(-500)));
      if (list(d.chId).some(m => m.id === d.id && m.senderUser === d.by)) remove(d.chId, d.id);
      return;
    }
    if (d.kind === "live") return hear(d);
    if (d.kind === "react") return setReact(d.chId, d.id, d.by, d.emoji, d.name);
    handler(e);
    if (d.kind === "msg") render();
  };
  // وصلت ✓✓ رمادي، اتشافت ✓✓ أزرق
  setInterval(() => {
    if (!app.me()) return;
    let changed = false;
    Object.keys(app.data().msgs).forEach(ch => {
      const box = ch === "ptt" ? log : $("msgList");
      const open = (ch === "ptt" || ch === app.ch().id) && box.offsetParent !== null && document.visibilityState === "visible";
      list(ch).forEach(m => {
        if (m.mine || m.ackSeen || (m.ackGot && !open)) return;
        bus.postMessage({ kind: "ack", ids: [m.id], to: m.senderUser, seen: open });
        m.ackGot = true; if (open) m.ackSeen = true; changed = true;
      });
    });
    if (changed) app.save();
  }, 1500);

  // لاسلكي مباشر: الصوت بيتبث وانت بتتكلم، ومفيش أي حاجة بتتحفظ
  log.style.display = "none"; delete app.data().msgs.ptt;
  const old = $("pttBigBtn"), big = old.cloneNode(true); old.replaceWith(big); big.onclick = null;
  const READY = "دوس مطوّل واتكلم. يسمعك اللي فاتح الصفحة دي بس";
  big.textContent = "دوس واتكلم"; $("pttStatus").textContent = READY;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ctx = null, held = false, mic = null, proc = null, playAt = 0, quiet = null;
  const audio = () => { if (!ctx) ctx = new Ctx(); if (ctx.state === "suspended") ctx.resume(); return ctx; };
  addEventListener("pointerdown", audio, true);
  const idle = () => { big.classList.remove("live"); big.textContent = "دوس واتكلم"; };
  // ضغط الصوت: عينة = بايت واحد (μ-law) على 8kHz
  const enc = (v) => { const x = Math.max(-1, Math.min(1, v)); return Math.round((Math.sign(x) * Math.log1p(255 * Math.abs(x)) / Math.log(256) + 1) * 127.5); };
  const dec = (b) => { const y = b / 127.5 - 1; return Math.sign(y) * (Math.pow(256, Math.abs(y)) - 1) / 255; };
  big.oncontextmenu = (e) => e.preventDefault();
  big.onpointerdown = async (e) => {
    e.preventDefault(); if (held || mic) return;
    held = true; big.setPointerCapture?.(e.pointerId); big.classList.add("live"); big.textContent = "اتكلم...";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!held) return stream.getTracks().forEach(t => t.stop());
      const c = audio(); mic = stream;
      const src = c.createMediaStreamSource(stream); proc = c.createScriptProcessor(2048, 1, 1);
      let pending = [];
      proc.onaudioprocess = (ev) => {
        const input = ev.inputBuffer.getChannelData(0), step = c.sampleRate / 8000;
        for (let i = 0; i < input.length; i += step) pending.push(enc(input[Math.floor(i)]));
        if (pending.length >= 1600) { bus.postMessage({ kind: "live", from: app.me().name, to: app.target(), data: btoa(String.fromCharCode(...pending)) }); pending = []; }
      };
      src.connect(proc); proc.connect(c.destination);
    } catch { held = false; idle(); alert("لازم تسمح للتطبيق بالميكروفون"); }
  };
  function release() {
    if (!held) return; held = false; idle();
    if (proc) { proc.disconnect(); proc.onaudioprocess = null; proc = null; }
    if (mic) { mic.getTracks().forEach(t => t.stop()); mic = null; }
  }
  big.onpointerup = big.onpointercancel = release;
  addEventListener("blur", release);
  function hear(d) {
    const me = app.me();
    const here = !$("pagePtt").classList.contains("hidden") && document.visibilityState === "visible";
    if (!me || !here || held || app.data().prefs.mute || (d.to && d.to !== me.username)) return;
    const c = audio(), bytes = atob(d.data), buf = c.createBuffer(1, bytes.length, 8000), out = buf.getChannelData(0);
    for (let i = 0; i < bytes.length; i++) out[i] = dec(bytes.charCodeAt(i));
    const node = c.createBufferSource(); node.buffer = buf; node.connect(c.destination);
    playAt = Math.max(playAt, c.currentTime + 0.15);
    if (playAt > c.currentTime + 1.5) playAt = c.currentTime + 0.15;
    node.start(playAt); playAt += buf.duration; window.__heard = (window.__heard || 0) + 1;
    $("pttStatus").textContent = "🔊 " + d.from + " بيتكلم";
    clearTimeout(quiet); quiet = setTimeout(() => { $("pttStatus").textContent = READY; }, 900);
  }

  // مفيش زرار تنزيل فوق ولا في الإعدادات
  $("topInstallBtn")?.remove();
  $("settingsInstallBtn")?.closest(".row-between")?.remove();
  render();
})();

// الحساب: اسم بس فوق، كلمة سر 8، تغييرها بالقديمة، ومنع تكرار الاسم واليوزر
(() => {
  if (!window.appEval) return;
  const A = window.appEval(`({ me: () => me, users: () => getUsers(),
    onSync: (f) => { const s = syncAccountUI; syncAccountUI = () => { s(); f(); }; },
    setPass: (p) => { me.password = p; saveUsers(getUsers().map(x => x.username === me.username ? me : x)); localStorage.setItem(SESSION_KEY, JSON.stringify(me)); } })`);
  const $ = (id) => document.getElementById(id);
  const css = document.createElement("style"); css.textContent = 'html[data-theme="dark"]{color-scheme:dark}'; document.head.append(css);
  const header = () => { if (A.me()) $("meSub").textContent = A.me().name; };
  A.onSync(header); header();
  // الأسامي اللي شفناها على الشبكة
  const known = () => JSON.parse(localStorage.getItem("known_users") || "{}");
  const bus = window.MeshBus, handler = bus.onmessage;
  bus.onmessage = (e) => {
    const d = e.data;
    if (d.kind === "presence") { const k = known(); if (k[d.username] !== d.name) { k[d.username] = d.name; localStorage.setItem("known_users", JSON.stringify(k)); } }
    return handler && handler(e);
  };
  const clean = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  const nameTaken = (name, mine) => A.users().some(u => u.username !== mine && clean(u.name) === clean(name)) || Object.entries(known()).some(([u, n]) => u !== mine && clean(n) === clean(name));
  const userTaken = (raw) => { const h = clean(raw).replace(/@.*$/, "") + "@wireless.com"; return A.users().some(u => u.username === h) || h in known(); };
  $("sPass").minLength = 8;
  document.querySelector("#fbStep4 .fb-desc").textContent = "اختار كلمة مرور قوية، 8 حروف أو أرقام على الأقل.";
  const next = $("fbNextBtn").onclick, fail = (t) => { $("fbErr").textContent = t; };
  const at = (n) => !$("fbStep" + n).classList.contains("hidden");
  $("fbNextBtn").onclick = () => {
    if (at(1) && nameTaken($("sName").value)) return fail("الاسم ده مستخدم من قبل.");
    if (at(2)) {
      const v = $("sUser").value.trim().replace(/@.*$/, "");
      if (!/^[A-Za-z0-9._-]{3,}$/.test(v)) return fail("اكتب اليوزر بحروف إنجليزي أو أرقام (3 على الأقل).");
      if (userTaken(v)) return fail("اليوزر ده مستخدم من قبل.");
    }
    if (at(4) && $("sPass").value.length < 8) return fail("كلمة المرور 8 على الأقل.");
    return next();
  };
  const saveProfile = $("saveProfileBtn").onclick;
  $("saveProfileBtn").onclick = () => {
    if (A.me() && nameTaken($("profNameInp").value, A.me().username)) { $("profileSavedMsg").textContent = "الاسم ده مستخدم من قبل."; return; }
    saveProfile(); header();
  };
  $("openChangePassBtn").onclick = () => {
    $("secTitle").textContent = "تغيير كلمة مرورك";
    $("secBody").innerHTML = '<input id="oldPassInp" type="password" placeholder="كلمة المرور القديمة" autocomplete="current-password"><input id="newPassInp" type="password" placeholder="كلمة المرور الجديدة (8 على الأقل)" autocomplete="new-password"><input id="confirmPassInp" type="password" placeholder="تأكيد كلمة المرور الجديدة" autocomplete="new-password"><button id="saveNewPassBtn" class="btn" type="button">حفظ كلمة المرور</button><div id="secMsg" class="sub"></div>';
    $("securityModal").classList.remove("hidden");
    $("saveNewPassBtn").onclick = () => {
      const msg = (t) => { $("secMsg").textContent = t; }, np = $("newPassInp").value;
      if ($("oldPassInp").value !== A.me().password) return msg("كلمة المرور القديمة غلط.");
      if (np.length < 8) return msg("الجديدة لازم 8 على الأقل.");
      if (np !== $("confirmPassInp").value) return msg("التأكيد مش زي الجديدة.");
      A.setPass(np); msg("تم تغيير كلمة المرور ✅");
      ["oldPassInp", "newPassInp", "confirmPassInp"].forEach(i => { $(i).value = ""; });
    };
  };
})();
