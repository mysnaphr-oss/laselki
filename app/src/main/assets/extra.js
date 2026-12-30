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
