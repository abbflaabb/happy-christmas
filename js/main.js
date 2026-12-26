"use strict";
/* الواجهة: الأزرار، الماوس واللمس، لوحة الكود، التصوير */

const $ = (id) => document.getElementById(id);
const store = {                                        // بعض المتصفحات تمنع التخزين
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* عادي */ } },
};

/* ───────── لوحة الكود: تكتب كود الموقع الحقيقي ───────── */
class CodePanel {
  constructor(el) { this.el = el; this.tokens = this.parse(); this.reset(); }
  parse() {
    const source = [buildLily, buildRose, buildTree, buildButterfly, butterflyPath, buildSnow].map((f) => f.toString()).join("\n\n");
    const rule = /("[^"\n]*"|`[^`]*`)|\b(const|let|for|of|if|else|return|function|new|continue)\b|\b(\d+\.?\d*)\b|([A-Za-z_$][\w$]*)(?=\()|\s+|[\w$]+|[^\s\w]/g;
    const out = [];
    for (const raw of source.split("\n")) {
      const line = raw.replace(/\s*\/\/.*$/, "");
      if (!line.trim() && raw.trim()) continue;
      for (const m of line.matchAll(rule)) out.push([m[0], m[1] ? "s" : m[2] ? "k" : m[3] ? "n" : m[4] ? "f" : ""]);
      out.push(["\n", ""]);
    }
    return out;
  }
  reset() { this.el.textContent = ""; this.at = 0; this.done = 0; this.typed = 0; this.line = null; this.newLine(); }
  newLine() { this.line = document.createElement("div"); this.el.append(this.line); this.span = null; }
  update(t) {
    let budget = min(floor(t * 115), 1e6) - this.typed;
    if (budget <= 0) return;
    if (budget > 4000) { this.typed += budget - 2500; budget = 2500; }
    while (budget > 0) {
      const [text, kind] = this.tokens[this.at];
      if (text === "\n") { this.newLine(); this.at = (this.at + 1) % this.tokens.length; this.done = 0; this.typed++; budget--; continue; }
      if (!this.done) { this.span = document.createElement("span"); if (kind) this.span.className = kind; this.line.append(this.span); }
      const n = min(budget, text.length - this.done);
      this.done += n; budget -= n; this.typed += n;
      this.span.textContent = text.slice(0, this.done);
      if (this.done >= text.length) { this.at = (this.at + 1) % this.tokens.length; this.done = 0; }
    }
    const rows = max(4, floor(this.el.clientHeight / (this.line.offsetHeight || 17)));
    while (this.el.childElementCount > rows) this.el.firstElementChild.remove();
  }
}

(async function main() {
  const canvas = $("stage"), fail = (msg) => { $("loading").hidden = true; $("error").hidden = false; $("error-text").textContent = msg; };
  let show;
  try { show = new Show(canvas); } catch { fail("متصفحك ما يدعم WebGL2. جرّب آخر نسخة من Chrome أو Edge أو Firefox أو Safari."); return; }

  // التخصيص: من الرابط أول، ثم المحفوظ
  const clean = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const link = new URLSearchParams(location.hash.slice(1)), saved = store.get("christmas") ?? {};
  show.text.greeting = clean(link.get("text") ?? saved.greeting, 32) || CONFIG.greeting;
  show.text.name = clean(link.get("name") ?? saved.name, 32);

  try { await show.load((k) => { $("bar").style.transform = `scaleX(${k})`; }); } catch (e) { console.error(e); fail("صار خطأ في تشغيل الرسوميات. حدّث المتصفح أو تعريف كرت الشاشة."); return; }
  const code = new CodePanel($("code")), music = new MusicBox();
  show.onBoom = () => music.boom();

  let t = matchMedia("(prefers-reduced-motion: reduce)").matches ? TIME.end : 0;
  let last = performance.now(), paused = false, chimed = false, slow = [], before = 0, lastScale = 1, tuned = false, recorder = null, stopAt = 0;
  $("loading").classList.add("gone");
  document.body.classList.add("ready");

  const replay = () => { t = 0; chimed = false; paused = false; show.reset(); code.reset(); };
  const step = (now) => {
    const dt = min((now - last) / 1000, 0.1);
    last = now;
    tick(dt);
    requestAnimationFrame(step);
  };
  function tick(dt) {
    if (!paused) t += dt;
    show.render(t, paused ? 0 : dt);
    if (show.codeOn) code.update(t);
    $("code").style.opacity = mix(1, 0.62, smoothstep(TIME.move, TIME.title, t)) * (1 - 0.72 * smoothstep(5.6, 6.8, t) * (1 - smoothstep(8.1, 9.1, t)));
    if (!chimed && t > TIME.title) { chimed = true; if (t < TIME.title + 1) music.chime(); }
    if (recorder && t > stopAt) recorder.stop();
    // لو الجهاز بطيء ننزّل الدقة تلقائي
    if (t > 1.5 && !document.hidden && dt > 0 && !show.pixel) {
      slow.push(dt);
      if (slow.length >= 50) {
        const mid = slow.sort((a, b) => a - b)[25];
        slow = [];
        if (tuned) return;
        if (before && mid > before * 0.93) { show.scale = lastScale; tuned = true; }   // تنزيل الدقة ما فاد: السبب من المتصفح، نرجّعها
        else if (mid > 0.024 && show.scale > 0.5) { before = mid; lastScale = show.scale; show.scale = max(0.5, show.scale * 0.8); }
        else before = 0;
      }
    }
  }
  requestAnimationFrame((n) => { last = n; step(n); });

  /* ───── الأزرار ───── */
  const press = (id, on) => $(id).setAttribute("aria-pressed", on);
  const toast = (msg) => { const el = $("toast"); el.textContent = msg; el.classList.add("on"); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("on"), 2600); };
  const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const setCode = (on) => { show.codeOn = on; document.body.classList.toggle("no-code", !on); press("b-code", on); };
  const actions = {
    "b-music": () => { if (!music.ctx) { music.on = true; music.start(() => t); press("b-music", true); } else press("b-music", music.toggle()); },
    "b-replay": replay,
    "b-code": () => setCode(!show.codeOn),
    "b-pixel": () => { show.pixel = !show.pixel; press("b-pixel", show.pixel); },
    "b-photo": () => { show.render(t, 0); canvas.toBlob((b) => { save(b, "happy-christmas.png"); toast("انحفظت الصورة"); }, "image/png"); },
    "b-video": () => record(),
    "b-edit": () => { $("f-text").value = show.text.greeting; $("f-name").value = show.text.name; $("edit").showModal(); },
    "b-full": () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); },
  };
  for (const id in actions) $(id).addEventListener("click", actions[id]);
  if (!document.fullscreenEnabled) $("b-full").hidden = true;
  const framed = window.top !== window;                // داخل إطار موقع ثاني التنزيل ممنوع
  if (framed) $("b-photo").hidden = true;
  if (framed || !canvas.captureStream || !window.MediaRecorder) $("b-video").hidden = true;
  if ($("b-photo").hidden && $("b-full").hidden) $("sep-save").hidden = true;

  function record() {
    if (recorder) { recorder.stop(); return; }
    const type = ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    const stream = canvas.captureStream(60);
    music.start(() => t);
    if (music.ctx) { const out = music.ctx.createMediaStreamDestination(); music.tap.connect(out); out.stream.getAudioTracks().forEach((a) => stream.addTrack(a)); }
    const parts = [];
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 18e6 });
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => {
      recorder = null; press("b-video", false);
      save(new Blob(parts, { type }), type.includes("mp4") ? "happy-christmas.mp4" : "happy-christmas.webm");
      toast("انحفظ الفيديو");
    };
    replay(); stopAt = TIME.end + 7; recorder.start(500); press("b-video", true);
    toast("يسجّل العرض كامل، 26 ثانية");
  }

  /* ───── نافذة التخصيص ───── */
  const shareable = /^https?:$/.test(location.protocol) && window.top === window;
  $("f-share").hidden = !shareable;
  const applyText = () => {
    show.text = { greeting: clean($("f-text").value, 32) || CONFIG.greeting, name: clean($("f-name").value, 32) };
    store.set("christmas", show.text);
    show.makeTitle();
  };
  $("f-form").addEventListener("submit", (e) => { e.preventDefault(); applyText(); $("edit").close(); replay(); });
  $("f-cancel").addEventListener("click", () => $("edit").close());
  $("f-share").addEventListener("click", async () => {
    applyText();
    const url = location.href.split("#")[0] + "#" + new URLSearchParams({ text: show.text.greeting, name: show.text.name });
    try { await navigator.clipboard.writeText(url); toast("انتسخ الرابط"); } catch { toast("ما قدرت أنسخ الرابط"); }
  });
  $("edit").addEventListener("click", (e) => { if (e.target === $("edit")) $("edit").close(); });

  /* ───── الماوس واللمس ───── */
  const fingers = new Map();
  let moved = 0, pinch = 0;
  const ndc = (e) => ({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2, when: performance.now() });
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 1) moved = 0;
    pinch = 0;
  });
  canvas.addEventListener("pointermove", (e) => {
    show.pointer = ndc(e); wake();
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f[0], dy = e.clientY - f[1];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    moved += abs(dx) + abs(dy);
    if (fingers.size === 1) { show.aim.yaw -= dx * 0.0055; show.aim.pitch = clamp(show.aim.pitch + dy * 0.0045, -0.4, 1.2); }
    else {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) show.aim.zoom = clamp(show.aim.zoom * pinch / d, 0.25, 1.7);
      pinch = d; moved = 99;
    }
  });
  const lift = (e) => {
    if (e.type === "pointerup" && fingers.has(e.pointerId) && moved < 7 && t > TIME.tree) { const p = ndc(e); show.launchAt(t, p.x, p.y); }
    fingers.delete(e.pointerId); pinch = 0;
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("dblclick", () => { show.aim = { yaw: 0, pitch: 0, zoom: 1 }; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); show.aim.zoom = clamp(show.aim.zoom * exp(e.deltaY * 0.0011), 0.25, 1.7); }, { passive: false });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("توقف كرت الشاشة عن الرسم. حدّث الصفحة."); });

  addEventListener("keydown", (e) => {
    wake();
    if ($("edit").open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === "Space") { if (e.target.closest?.("button")) return; e.preventDefault(); paused = !paused; toast(paused ? "توقف" : "شغّال"); return; }
    const id = { KeyM: "b-music", KeyR: "b-replay", KeyC: "b-code", KeyP: "b-pixel", KeyS: "b-photo", KeyV: "b-video", KeyE: "b-edit", KeyF: "b-full" }[e.code];
    if (id && !$(id).hidden) { e.preventDefault(); $(id).click(); }
  });

  // الموسيقى تبدأ مع أول لمسة
  const wakeMusic = (e) => {
    removeEventListener("pointerdown", wakeMusic, true); removeEventListener("keydown", wakeMusic, true);
    $("hint").classList.remove("on");
    if (e.target.closest?.("#b-music") || e.code === "KeyM") return;
    music.start(() => t); press("b-music", true);
  };
  addEventListener("pointerdown", wakeMusic, true);
  addEventListener("keydown", wakeMusic, true);
  document.addEventListener("visibilitychange", () => music.sleep(document.hidden));

  // الأزرار تختفي لما ما تتحرك
  let idle;
  function wake() { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 4500); }
  addEventListener("pointerdown", wake, true);
  wake();
  setTimeout(() => { if (!music.ctx) $("hint").classList.add("on"); }, 900);
  setTimeout(() => $("hint").classList.remove("on"), 9000);
  setCode(true);

  // للتجربة من أدوات المطور: christmas.seek(12)
  window.christmas = { show, music, replay, tick, seek: (s) => { t = s; }, pause: (p = true) => { paused = p; }, get time() { return t; } };
})();
