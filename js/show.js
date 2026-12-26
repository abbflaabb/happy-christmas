"use strict";
/* المحرك: يرسم كل فريم */

const KEY_LIGHT = V.norm([-0.5, -0.75, 0.72]);
const NEAR = 0.3, FAR = 90;

class Show {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no-webgl2");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("no-hdr");
    gl.getExtension("OES_texture_float_linear");
    this.canvas = canvas;
    const small = matchMedia("(pointer: coarse)").matches || (navigator.deviceMemory ?? 8) <= 4;
    this.tier = small ? { q: 0.6, shadow: 1024, taps: 5, dpr: 1.75, samples: 2 } : { q: 1, shadow: 2048, taps: 10, dpr: 2, samples: 4 };
    this.tier.samples = min(this.tier.samples, gl.getParameter(gl.MAX_SAMPLES));
    this.scale = 1; this.pixel = false; this.codeOn = true;
    this.yaw = this.pitch = 0; this.zoom = 1;
    this.aim = { yaw: 0, pitch: 0, zoom: 1 };
    this.rockets = []; this.flash = [0, 0, 0]; this.nextRocket = 0; this.onBoom = () => {};
    this.text = { greeting: CONFIG.greeting, name: "" };
    this.free = null; this.pointer = null;
    this.random = makeRandom(1);
  }

  /* نبني المشهد على مراحل عشان الصفحة ما تعلّق */
  async load(progress) {
    const gl = this.gl, q = this.tier.q, P = (v, f) => new Program(gl, v, f);
    const pause = () => new Promise((r) => setTimeout(r, 0));
    const steps = [
      () => { this.mesh = P(SH.meshVS, SH.meshFS); this.depthOnly = P(SH.meshVS, SH.shadowFS); this.sprite = P(SH.spriteVS, SH.spriteFS); },
      () => {
        this.sky = P(SH.screenVS, SH.skyFS); this.ao = P(SH.screenVS, SH.aoFS); this.aoApply = P(SH.screenVS, SH.aoApplyFS);
        this.down = P(SH.screenVS, SH.downFS); this.up = P(SH.screenVS, SH.upFS); this.final = P(SH.screenVS, SH.finalFS);
        this.titleP = P(SH.titleVS, SH.titleFS); this.flare = P(SH.screenVS, SH.flareFS);
        this.empty = gl.createVertexArray();
        this.shadowMap = new Target(gl, this.tier.shadow, this.tier.shadow, { color: false, depth: true });
      },
      () => { this.bouquet = buildBouquet(q).upload(gl); },
      () => { this.tree = buildTree(q).upload(gl); },
      () => { this.land = buildLand(q).upload(gl); this.gifts = buildGifts().upload(gl); this.butterfly = buildButterfly().upload(gl); },
      () => {
        this.snow = new Points(gl, buildSnow(q)); this.dust = new Points(gl, buildDust(q)); this.sparks = new Points(gl, buildSparks(q));
        this.trailData = new Float32Array(700 * 8).fill(-99); this.trailAt = 0; this.trail = new Points(gl, this.trailData, true);
        this.makeTitle();
      },
    ];
    for (let i = 0; i < steps.length; i++) { await pause(); steps[i](); progress((i + 1) / steps.length); }
  }

  /* ───── الكتابة الذهبية ───── */
  makeTitle() {
    const gl = this.gl, { greeting, name } = this.text, arabic = /[\u0590-\u08ff]/;
    const font = (s, px) => arabic.test(s)
      ? `700 ${px}px "Aref Ruqaa", "Diwan Thuluth", "Arabic Typesetting", "Geeza Pro", "Segoe UI", serif`
      : `700 ${px}px "Segoe Script", "Snell Roundhand", "Savoye LET", "Dancing Script", "Brush Script MT", cursive`;
    const c = document.createElement("canvas"), x = c.getContext("2d"), pad = 90;
    let px = 210;
    x.font = font(greeting, px);
    const wide = x.measureText(greeting).width;
    if (wide > 1800) px *= 1800 / wide;
    x.font = font(greeting, px);
    const w1 = x.measureText(greeting).width, px2 = px * 0.56;
    x.font = font(name, px2);
    const w2 = name ? x.measureText(name).width : 0;
    c.width = Math.ceil(max(w1, w2) + pad * 2); c.height = Math.ceil(px * 1.45 + (name ? px2 * 1.45 : 0) + pad);
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = font(greeting, px); x.fillText(greeting, c.width / 2, pad / 2 + px * 0.72);
    if (name) { x.font = font(name, px2); x.fillText(name, c.width / 2, pad / 2 + px * 1.45 + px2 * 0.6); }
    if (this.titleTex) gl.deleteTexture(this.titleTex);
    this.titleTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.titleTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.titleSize = [c.width, c.height]; this.rtl = arabic.test(greeting) ? 1 : 0;
    this.size = null;
  }

  /* ───── المقاسات ───── */
  resize() {
    const gl = this.gl, c = this.canvas, dpr = min(devicePixelRatio || 1, this.tier.dpr);
    const W = max(2, Math.round(c.clientWidth * dpr)), H = max(2, Math.round(c.clientHeight * dpr));
    const key = [W, H, this.scale, this.pixel, this.codeOn].join();
    if (key === this.size) return;
    this.size = key;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const k = this.pixel ? 250 / min(W, H) : this.scale, w = max(2, Math.round(W * k)), h = max(2, Math.round(H * k));
    [this.msaa, this.scene, this.aoT, ...(this.bloom ?? [])].forEach((t) => t && t.free());
    if (this.over) gl.deleteFramebuffer(this.over);
    this.msaa = new Target(gl, w, h, { samples: this.tier.samples || 1 });
    this.scene = new Target(gl, w, h, { depth: true, filter: this.pixel ? gl.NEAREST : gl.LINEAR });
    this.over = gl.createFramebuffer();                 // نفس الصورة بدون العمق
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.over);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scene.tex, 0);
    this.aoT = new Target(gl, max(1, w >> 1), max(1, h >> 1), { hdr: false });
    this.bloom = [];
    for (let i = 1; i <= 7; i++) this.bloom.push(new Target(gl, max(1, w >> i), max(1, h >> i)));

    const aspect = W / H, portrait = aspect < 0.95, code = this.codeOn && !(!portrait && c.clientWidth < 700);
    this.view = { aspect, shift: !code ? [0, 0] : portrait ? [0, 0.22] : [0.24, 0] };
    // مكان الكتابة: فوق النجمة مباشرة
    const cam = cameraAt(99, this.view), proj = M4.perspective(FOV, aspect, NEAR, FAR, ...this.view.shift);
    const star = M4.project(M4.mul(proj, M4.lookAt(cam.eye, cam.target)), [0, 0, 6.0]);
    const room = 1 - abs(this.view.shift[0]), ratio = this.titleSize[0] / this.titleSize[1];
    let th = this.text.name ? 0.27 : 0.21, tw = th * ratio / aspect;
    const fit = min(1, room * (portrait ? 0.99 : 0.90) / tw);
    th *= fit; tw *= fit;
    this.title = { x: this.view.shift[0], y: min(1 - th + 0.02, star[1] + th + (portrait ? 0.07 : 0.01)), w: tw, h: th };
    this.path = butterflyPath(this.view, this.title, this.rtl);
  }

  camera(t, dt) {
    const e = 1 - exp(-dt * 9);
    this.yaw += (this.aim.yaw - this.yaw) * e; this.pitch += (this.aim.pitch - this.pitch) * e; this.zoom += (this.aim.zoom - this.zoom) * e;
    const { eye, target } = cameraAt(t, this.view), d = V.sub(eye, target), r = V.len(d);
    const settle = smoothstep(TIME.end, TIME.end + 4, t);
    const yaw = Math.atan2(d[1], d[0]) + this.yaw + 0.11 * sin(0.28 * (t - TIME.end)) * settle;
    const pitch = clamp(Math.asin(d[2] / r) + this.pitch, -0.03, 1.4), dist = r * this.zoom;
    const at = V.add(target, V.mul([cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)], dist));
    at[2] = max(at[2], groundHeight(at[0], at[1]) + 0.35);
    return { eye: at, target };
  }

  /* ───── الألعاب النارية ───── */
  launch(t, at, kind) {
    const R = this.random, sets = [[[1, .25, .3], [1, .75, .2]], [[.3, .6, 1], [.9, .4, 1]], [[1, .8, .35], [1, .35, .1]], [[.35, 1, .55], [1, 1, .6]], [[1, .35, .75], [1, .8, .9]]];
    const [a, b] = sets[floor(R() * sets.length)];
    this.rockets.push({ at: at ?? [R.range(-7, 7.5), R.range(9, 15), R.range(5.4, 8.6)], born: t + 1, a, b, kind: kind ?? (R() < 0.18 ? 1 : R() < 0.3 ? 2 : 0), boomed: false });
    if (this.rockets.length > 9) this.rockets.shift();
  }
  launchAt(t, nx, ny) {                               // مكان الضغطة على الشاشة
    const { eye, dir } = this.ray(nx, ny);
    const k = (11 - eye[1]) / (abs(dir[1]) < 0.05 ? 0.05 : dir[1]), dist = k > 0 && k < 45 ? k : 24;
    const p = V.add(eye, V.mul(dir, dist));
    p[2] = clamp(p[2], 2.4, 12);
    this.launch(t, p, this.random() < 0.3 ? 1 : undefined);
  }
  ray(nx, ny) {
    const far = M4.project(this.inv, [nx, ny, 0.9]);
    return { eye: this.eye, dir: V.norm(V.sub(far, this.eye)) };
  }

  reset() { this.rockets = []; this.free = null; this.nextRocket = 0; this.trailData.fill(-99); this.aim = { yaw: 0, pitch: 0, zoom: 1 }; }

  /* ───── الفراشة: بعد العرض تتبع الماوس ───── */
  fly(t, dt, eye) {
    let pos, vel;
    if (t < TIME.end) {
      this.free = null;
      pos = samplePath(this.path, t);
      vel = V.mul(V.sub(samplePath(this.path, t + 0.12), samplePath(this.path, t - 0.12)), 4.2);
    } else {
      if (!this.free) this.free = { p: samplePath(this.path, 18.9), v: [0, 0, 0] };
      const f = this.free;
      let goal = idlePath(t);
      if (this.pointer && performance.now() - this.pointer.when < 5000) {
        const { dir } = this.ray(this.pointer.x, this.pointer.y), w = t * 2.3;
        goal = V.add(V.add(eye, V.mul(dir, V.len(V.sub(eye, [0, -2.6, 3])))), [0.22 * sin(w), 0.2 * cos(w * 0.8), 0.16 * sin(w * 1.7)]);
        goal[2] = max(goal[2], 0.4);
      }
      const pull = V.sub(V.mul(V.sub(goal, f.p), 5), V.mul(f.v, 3.4));
      f.v = V.add(f.v, V.mul(pull, dt)); f.p = V.add(f.p, V.mul(f.v, dt));
      pos = f.p; vel = f.v;
      if (dt > 0) {
        for (let i = 0; i < 4; i++) {
          const r = () => (this.random() - 0.5);
          this.trailData.set([pos[0] + r() * 0.15, pos[1] + r() * 0.15, pos[2] + r() * 0.15, t, r() * 0.45, r() * 0.45, r() * 0.45, this.random()], this.trailAt * 8);
          this.trailAt = (this.trailAt + 1) % 700;
        }
        this.trail.update(this.trailData);
      }
    }
    const y = V.norm(V.add(vel, [0, 0.02, 0.35])), up = V.add(V.mul(V.norm(V.sub(eye, pos)), 0.9), [0.15, 0, 0.55]);
    const x = V.norm(V.cross(y, up));
    return M4.basis(x, y, V.cross(x, y), 0.34, pos);
  }

  /* ───── الفريم ───── */
  render(t, dt = 1 / 60) {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    this.resize();
    const { aspect, shift } = this.view, proj = M4.perspective(FOV, aspect, NEAR, FAR, ...shift);
    const { eye, target } = this.camera(t, dt), vp = M4.mul(proj, M4.lookAt(eye, target));
    this.eye = eye; this.inv = M4.invert(vp);
    const night = smoothstep(TIME.move, TIME.tree + 2, t), lit = smoothstep(11.4, 15, t), after = t > TIME.move;

    // جدول الألعاب النارية
    if (t > TIME.title + 2.5 && dt > 0) {
      if (!this.nextRocket) { for (let i = 0; i < 6; i++) this.rockets.push(null) && this.rockets.pop(); this.finale = 6; this.nextRocket = t; }
      if (t >= this.nextRocket) {
        this.launch(t, null, this.finale === 6 ? 1 : undefined);
        this.nextRocket = t + (--this.finale > 0 ? this.random.range(0.45, 0.95) : this.random.range(4.5, 9));
      }
    }
    this.flash = [0, 0, 0];
    this.rockets = this.rockets.filter((r) => t - r.born < 3);
    for (const r of this.rockets) {
      const age = t - r.born;
      if (age < 0) continue;
      if (!r.boomed) { r.boomed = true; this.onBoom(); }
      this.flash = V.add(this.flash, V.mul(V.add(r.a, [0.15, 0.15, 0.15]), 0.16 * exp(-age * 3)));
    }

    // 1) خريطة الظل
    const follow = smoothstep(TIME.move, TIME.move + 2, t), center = V.mix([0, -5, 2.6], [0.2, -0.3, 2.6], follow), reach = mix(2.1, 4.9, follow);
    const lvp = M4.mul(M4.ortho(reach, 20 - reach * 1.6, 20 + reach * 1.6), M4.lookAt(V.add(center, V.mul(KEY_LIGHT, 20)), center));
    const wing = this.fly(t, dt, eye), flap = 0.35 + 0.75 * sin(t * 17);
    const still = M4.model(), mBouquet = bouquetMatrix(t), mTree = M4.model([0, 0, 0], 1, 0.2 * (t - TIME.end));
    const solids = (p) => {
      p.use({ uFly: 1, uM: mBouquet }); this.bouquet.draw();
      if (after) { p.use({ uM: mTree }); this.tree.draw(); p.use({ uM: still }); this.gifts.draw(); }
      p.use({ uFly: 0, uM: wing, uFlap: flap }); this.butterfly.draw();
    };
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this.shadowMap.bind();
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.depthOnly.use({ uVP: lvp, uPath: this.path, uT: t });
    solids(this.depthOnly);

    // 2) المشهد
    this.msaa.bind();
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    this.sky.use({ uInv: this.inv, uEye: eye, uT: t, uNight: night, uFlash: this.flash, uAspect: aspect, uShift: shift });
    this.quad();
    gl.enable(gl.DEPTH_TEST);
    this.bind(0, this.shadowMap.depth);
    this.mesh.use({ uVP: vp, uEye: eye, uKey: KEY_LIGHT, uLVP: lvp, uShadow: 0, uT: t, uNight: night, uTree: lit, uPath: this.path,
      uShadowPx: mix(5, 2.6, follow) / this.tier.shadow, uTaps: this.tier.taps, uFlash: this.flash });
    solids(this.mesh);
    if (after) { this.mesh.use({ uFly: 2, uM: still }); this.land.draw(); }

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    this.sprite.use({ uVP: vp, uEye: eye, uT: t, uPath: this.path, uScale: this.msaa.h / Math.tan(FOV / 2) });
    for (const r of this.rockets) {
      this.sprite.use({ uMode: 3, uAt: r.at, uColA: r.a, uColB: r.b, uKind: r.kind, uAge: t - r.born });
      this.sparks.draw();
    }
    if (t < TIME.end + 2) { this.sprite.use({ uMode: 1 }); this.dust.draw(); }
    if (t > TIME.end) { this.sprite.use({ uMode: 2 }); this.trail.draw(); }
    if (after) { this.sprite.use({ uMode: 0 }); this.snow.draw(); }
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    // 3) دمج التنعيم ثم الظل الناعم بين الأسطح
    const { w, h } = this.scene;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    this.aoT.bind();
    this.bind(0, this.scene.depth);
    this.ao.use({ uDepth: 0, uProj: proj, uPx: [1 / w, 1 / h], uRadius: mix(0.16, 0.30, follow) });
    this.quad();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.over); gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    this.bind(0, this.aoT.tex);
    this.aoApply.use({ uAO: 0, uPx: [1 / this.aoT.w, 1 / this.aoT.h] });
    this.quad();

    // 4) توهج النجمة والكتابة
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const glow = smoothstep(TIME.star, TIME.star + 0.9, t);
    if (glow > 0) {
      const s = M4.project(vp, [0, 0, BASE_Z + CONFIG.treeHeight + 0.27]);
      if (s[2] < 1) { this.flare.use({ uAt2: [s[0], s[1]], uAspect: aspect, uT: t, uSize: 8.6 / V.len(V.sub(eye, [0, 0, 5.52])), uPower: glow * (1 + 0.15 * sin(t * 2.3)) + 2 * exp(-abs(t - TIME.star - 0.5) * 5) }); this.quad(); }
    }
    if (t > TIME.title) {
      this.bind(0, this.titleTex); this.bind(1, this.scene.depth);
      this.titleP.use({ uTex: 0, uDepth: 1, uProj: proj, uT: t, uC: [this.title.x, this.title.y], uH: [this.title.w, this.title.h], uRtl: this.rtl, uView: [w, h],
        uTexPx: [1 / this.titleSize[0], 1 / this.titleSize[1]], uReveal: 0.03 + 1.05 * clamp((t - TIME.title) / 2.4), uOcc: t < 18 && this.zoom > 0.97 ? 1 : 0 });
      gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);

    // 5) التوهج العام (Bloom)
    let src = this.scene;
    this.bloom.forEach((b, i) => {
      b.bind(); this.bind(0, src.tex);
      this.down.use({ uTex: 0, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 });
      this.quad(); src = b;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) {
      const a = this.bloom[i], b = this.bloom[i - 1];
      b.bind(); this.bind(0, a.tex);
      this.up.use({ uTex: 0, uPx: [1 / a.w, 1 / a.h], uGain: 0.86 });
      this.quad();
    }
    gl.disable(gl.BLEND);

    // 6) الألوان النهائية على الشاشة
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.bind(0, this.scene.tex); this.bind(1, this.bloom[0].tex);
    this.final.use({ uTex: 0, uBloom: 1, uT: t, uPixel: this.pixel ? 1 : 0, uRes: [w, h], uView: [this.canvas.width, this.canvas.height] });
    this.quad();
  }
  bind(unit, tex) { this.gl.activeTexture(this.gl.TEXTURE0 + unit); this.gl.bindTexture(this.gl.TEXTURE_2D, tex); }
  quad() { this.gl.bindVertexArray(this.empty); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
}
