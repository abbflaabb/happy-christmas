"use strict";
/* رياضيات + أدوات WebGL2 (بدون أي مكتبة) */

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const { sin, cos, abs, min, max, sqrt, pow, exp, floor, PI } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const rad = (d) => d * PI / 180;

/* عشوائي ثابت: نفس الشجرة كل مرة */
function makeRandom(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.normal = () => sqrt(-2 * Math.log(1 - next())) * cos(TAU * next());
  return next;
}

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  scale: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
};

/* محاور محلية: z باتجاه axis */
function frameFrom(axis, spin = 0) {
  const z = V.norm(axis);
  const x = V.norm(V.cross(abs(z[2]) < 0.95 ? [0, 0, 1] : [0, 1, 0], z));
  const y = V.cross(z, x), c = cos(spin), s = sin(spin);
  return [V.add(V.mul(x, c), V.mul(y, s)), V.sub(V.mul(y, c), V.mul(x, s)), z];
}
const toWorld = (f, p) => [
  p[0] * f[0][0] + p[1] * f[1][0] + p[2] * f[2][0],
  p[0] * f[0][1] + p[1] * f[1][1] + p[2] * f[2][1],
  p[0] * f[0][2] + p[1] * f[1][2] + p[2] * f[2][2]];
const rotZ = (a) => [[cos(a), sin(a), 0], [-sin(a), cos(a), 0], [0, 0, 1]];

const M4 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  perspective(fov, aspect, near, far, sx, sy) {
    const f = 1 / Math.tan(fov / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (far + near) / (near - far), -1,
      0, 0, 2 * far * near / (near - far), 0]);
  },
  ortho(r, near, far) {
    return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
  },
  lookAt(eye, target) {
    const f = V.norm(V.sub(target, eye)), r = V.norm(V.cross(f, [0, 0, 1])), u = V.cross(r, f);
    return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0,
      -V.dot(r, eye), -V.dot(u, eye), V.dot(f, eye), 1]);
  },
  model(pos = [0, 0, 0], scale = 1, angle = 0) {
    const c = cos(angle) * scale, s = sin(angle) * scale;
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, scale, 0, pos[0], pos[1], pos[2], 1]);
  },
  basis(x, y, z, s, p) {
    return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0,
      z[0] * s, z[1] * s, z[2] * s, 0, p[0], p[1], p[2], 1]);
  },
  project(m, p) {
    const o = [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
    return [o[0] / o[3], o[1] / o[3], o[2] / o[3]];
  },
  invert(m) {
    const a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map((c) => +(c === r))]);
    for (let c = 0; c < 4; c++) {
      let p = c;
      for (let r = c + 1; r < 4; r++) if (abs(a[r][c]) > abs(a[p][c])) p = r;
      [a[c], a[p]] = [a[p], a[c]];
      const d = a[c][c];
      for (let k = 0; k < 8; k++) a[c][k] /= d;
      for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r][c]; for (let k = 0; k < 8; k++) a[r][k] -= f * a[c][k]; }
    }
    const o = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c];
    return o;
  },
};

/* ───────── WebGL2 ───────── */
class Program {
  constructor(gl, vs, fs) {
    this.gl = gl;
    this.id = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n" + src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(this.id, sh);
    }
    gl.linkProgram(this.id);
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(this.id));
    this.u = {};
    const n = gl.getProgramParameter(this.id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(this.id, i);
      this.u[info.name.replace("[0]", "")] = [gl.getUniformLocation(this.id, info.name), info.type];
    }
  }
  use(values) {
    const gl = this.gl;
    gl.useProgram(this.id);
    for (const k in values) {
      const u = this.u[k];
      if (!u) continue;
      const v = values[k], [loc, type] = u;
      if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(loc, false, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
      else if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else gl.uniform1i(loc, v);
    }
    return this;
  }
}

function makeTexture(gl, w, h, internal, format, type, filter, data = null) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/* شاشة وهمية للرسم */
class Target {
  constructor(gl, w, h, { hdr = true, depth = false, samples = 0, color = true, filter } = {}) {
    Object.assign(this, { gl, w, h, tex: null, depth: null, rb: [] });
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const internal = hdr ? gl.RGBA16F : gl.RGBA8;
    if (samples) {
      for (const [fmt, at] of [[internal, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        const rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb);
        this.rb.push(rb);
      }
    } else {
      if (color) {
        this.tex = makeTexture(gl, w, h, internal, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, filter ?? gl.LINEAR);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      } else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
      if (depth) {
        this.depth = makeTexture(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, color ? gl.NEAREST : gl.LINEAR);
        if (!color) {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        }
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
      }
    }
    this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }
  bind() { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo); this.gl.viewport(0, 0, this.w, this.h); }
  free() {
    const gl = this.gl;
    gl.deleteFramebuffer(this.fbo);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.depth) gl.deleteTexture(this.depth);
    this.rb.forEach((r) => gl.deleteRenderbuffer(r));
  }
}

/* ───────── باني المجسمات ─────────
   كل خلية (مربع صغير) لها 4 رؤوس مستقلة، عشان تطير لحالها ثم تكوّن سطح ناعم.
   الرأس = 32 بايت: مكان، اتجاه، لون، uv، وقت الظهور والخامة، لون إضافي */
const STRIDE = 32;
class Geo {
  constructor(cells = 65536) { this.cells = 0; this.alloc(cells); }
  alloc(cap) {
    const buf = new ArrayBuffer(cap * 4 * STRIDE);
    if (this.u8) new Uint8Array(buf).set(this.u8.subarray(0, this.cells * 4 * STRIDE));
    this.cap = cap;
    this.f32 = new Float32Array(buf); this.u8 = new Uint8Array(buf); this.i8 = new Int8Array(buf); this.u16 = new Uint16Array(buf);
  }
  vertex(v, px, py, pz, nx, ny, nz, col, phase, u, w, birth, mat, tint) {
    const f = v * 8, b = v * STRIDE, h = v * 16;
    this.f32[f] = px; this.f32[f + 1] = py; this.f32[f + 2] = pz;
    this.i8[b + 12] = nx * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = nz * 127;
    this.u8[b + 16] = clamp(col[0], 0, 255); this.u8[b + 17] = clamp(col[1], 0, 255); this.u8[b + 18] = clamp(col[2], 0, 255);
    this.u8[b + 19] = phase * 255;
    this.u16[h + 10] = u * 65535; this.u16[h + 11] = w * 65535;
    this.u16[h + 12] = birth * 2000; this.u16[h + 13] = mat;
    this.u8[b + 28] = tint[0]; this.u8[b + 29] = tint[1]; this.u8[b + 30] = tint[2]; this.u8[b + 31] = tint[3] ?? 255;
  }
  /* سطح منحني: shape(s, t) ترجع نقطة محلية */
  sheet(ns, nt, shape, { origin = [0, 0, 0], frame = null, mat = 0, color = [255, 255, 255], phase = 0, birth = 0, tint = [0, 0, 0, 0] }) {
    const R = ns + 1, Q = nt + 1, P = new Float32Array(R * Q * 3), N = new Float32Array(R * Q * 3);
    for (let i = 0, k = 0; i < R; i++) for (let j = 0; j < Q; j++, k += 3) {
      let p = shape(i / ns, j / nt);
      if (frame) p = toWorld(frame, p);
      P[k] = p[0] + origin[0]; P[k + 1] = p[1] + origin[1]; P[k + 2] = p[2] + origin[2];
    }
    for (let i = 0; i < R; i++) for (let j = 0; j < Q; j++) {
      const a = (max(i - 1, 0) * Q + j) * 3, b = (min(i + 1, ns) * Q + j) * 3, c = (i * Q + max(j - 1, 0)) * 3, d = (i * Q + min(j + 1, nt)) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z), k = (i * Q + j) * 3;
      if (l > 1e-12) { N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; }
    }
    for (let j = 0; j < Q; j++) for (const [i, from] of [[0, 1], [ns, ns - 1]]) {   // الأقطاب ما لها اتجاه، نأخذ اتجاه الصف اللي جنبها
      const k = (i * Q + j) * 3, f = (from * Q + j) * 3;
      if (!N[k] && !N[k + 1] && !N[k + 2]) { N[k] = N[f]; N[k + 1] = N[f + 1]; N[k + 2] = N[f + 2]; }
    }
    if (this.cells + ns * nt > this.cap) this.alloc(max(this.cap * 2, this.cells + ns * nt));
    const timed = typeof birth === "function";
    for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
      const k0 = (i * Q + j) * 3, when = timed ? birth(P[k0], P[k0 + 1], P[k0 + 2]) : birth, v = this.cells++ * 4;
      for (let c = 0; c < 4; c++) {
        const ii = i + (c & 1), jj = j + (c >> 1), k = (ii * Q + jj) * 3;
        this.vertex(v + c, P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], color, phase, ii / ns, jj / nt, when, mat, tint);
      }
    }
  }
  blob(center, radii, ns, nt, opts) {
    const f = opts.frame;
    this.sheet(ns, nt, (s, t) => {
      const e = s * PI, a = -t * TAU;
      return [sin(e) * cos(a) * radii[0], sin(e) * sin(a) * radii[1], -cos(e) * radii[2]];
    }, { ...opts, frame: f, origin: center });
  }
  tube(path, radius, sides, opts) {
    const n = path.length - 1;
    const rings = path.map((p, i) => {
      const t = V.norm(V.sub(path[min(i + 1, n)], path[max(i - 1, 0)])), a = V.norm(V.cross(t, [0.31, 0.52, 0.79]));
      return [p, a, V.cross(t, a)];
    });
    this.sheet(n, sides, (s, t) => {
      const [p, a, b] = rings[Math.round(s * n)], q = t * TAU, r = typeof radius === "function" ? radius(s) : radius;
      return V.add(p, V.add(V.mul(a, cos(q) * r), V.mul(b, sin(q) * r)));
    }, opts);
  }
  upload(gl) {
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer(), n = this.cells;
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.u8.subarray(0, n * 4 * STRIDE), gl.STATIC_DRAW);
    [[3, gl.FLOAT, false, 0], [4, gl.BYTE, true, 12], [4, gl.UNSIGNED_BYTE, true, 16], [2, gl.UNSIGNED_SHORT, true, 20],
      [2, gl.UNSIGNED_SHORT, false, 24], [4, gl.UNSIGNED_BYTE, true, 28]].forEach(([size, type, norm, off], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, norm, STRIDE, off);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.u8 = this.i8 = this.f32 = this.u16 = null;
    return { count: n * 6, draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, 0); } };
  }
}

/* نقاط (ثلج، غبار، ألعاب نارية): كل نقطة 8 أرقام */
class Points {
  constructor(gl, data, dynamic = false) {
    this.gl = gl; this.count = data.length / 8;
    this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
    gl.bindVertexArray(null);
  }
  update(data) { this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.vbo); this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, data); }
  draw() { this.gl.bindVertexArray(this.vao); this.gl.drawArrays(this.gl.POINTS, 0, this.count); }
}
