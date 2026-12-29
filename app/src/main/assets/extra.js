(() => {
  const $ = (id) => document.getElementById(id);
  const pick = document.createElement("input"); pick.type = "file"; pick.accept = "image/*"; pick.style.display = "none";
  const cam = document.createElement("button"); cam.type = "button"; cam.className = "icon-btn"; cam.textContent = "📷"; cam.onclick = () => pick.click();
  $("sendBtn").before(cam, pick);
  // ضغط تلقائي: نصغّر ونقلل الجودة لحد ما تبقى حوالي 40 كيلوبايت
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
      URL.revokeObjectURL(img.src); window.sendImage(out);
    };
    img.src = URL.createObjectURL(f);
  };
  const fix = () => document.querySelectorAll('audio[src^="data:image/jpeg;base64,"]').forEach(a => {
    const i = new Image(); i.src = a.getAttribute("src"); i.style.cssText = "max-width:220px;border-radius:10px;display:block"; a.replaceWith(i);
  });
  new MutationObserver(fix).observe($("msgList"), { childList: true }); fix();
  ["authInstallBtn", "topInstallBtn", "settingsInstallBtn"].forEach(id => { $(id).onclick = () => Native.shareApp(); });
  const k = document.createElement("button"); k.type = "button"; k.className = "btn btn-soft"; k.textContent = "🔑 تغيير كلمة سر التشفير"; k.onclick = () => Native.changeKey();
  $("pagePrefs").append(k);
})();
