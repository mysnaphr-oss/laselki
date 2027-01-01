// تشفير AES-GCM بكلمة سر المجموعة
(() => {
  let key = null;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (u) => { let s = ""; u.forEach(b => s += String.fromCharCode(b)); return btoa(s); };
  const un = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function setKey(pass) {
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
    key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode("laselki-mesh-v1"), iterations: 120000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", await crypto.subtle.exportKey("raw", key)));
    document.title = "اتصال لاسلكي — رمز المجموعة: " + [...h.slice(0, 3)].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  window.MeshBus = { onmessage: null, async postMessage(d) {
    if (!key) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(d))));
    const all = new Uint8Array(12 + c.length); all.set(iv); all.set(c, 12);
    Net.send(JSON.stringify({ id: crypto.randomUUID(), ttl: d.kind === "live" ? 5 : 50, kind: d.kind, enc: b64(all) }));
  } };
  Net.on(async (s) => {
    if (!key) return;
    try {
      const all = un(JSON.parse(s).enc);
      const data = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, key, all.slice(12))));
      window.MeshBus.onmessage && window.MeshBus.onmessage({ data });
    } catch {}
  });
  function ask() {
    const box = document.createElement("div");
    box.className = "modal-backdrop";
    box.innerHTML = '<form class="modal-card"><b>كلمة سر التشفير (نفسها عند مجموعتك)</b><input type="password" minlength="8" required><button class="btn">حفظ</button></form>';
    box.firstChild.onsubmit = async (e) => { e.preventDefault(); const p = box.querySelector("input").value; localStorage.setItem("mesh_pass", p); await setKey(p); box.remove(); };
    document.body.append(box);
  }
  window.Native = { changeKey: ask, shareApp: () => alert("انسخ ملف التثبيت Laselki Setup على فلاشة أو شبكة وثبّته على الجهاز التاني.") };
  addEventListener("DOMContentLoaded", () => { const p = localStorage.getItem("mesh_pass"); p ? setKey(p) : ask(); });
})();
