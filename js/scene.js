"use strict";
/* بناء المشهد: الباقة، الشجرة، الهدايا، الفراشة، الثلج */

/* ───────── الإعدادات: غيّرها على كيفك ───────── */
const CONFIG = {
  greeting: "Happy Christmas",
  treeHeight: 4.6,
  treeRadius: 1.75,
  branches: 430,
  ornaments: 95,
  lights: 250,
  snowflakes: 5200,
};

/* التوقيت بالثواني */
const TIME = { bouquet: 1.2, move: 9.2, tree: 10.2, star: 14.7, title: 15.4, end: 19 };
const BASE_Z = 0.65;
const BOUQUET_START = [0, -5, 2.9], BOUQUET_END = [2.35, -1.75, 1.13], BOUQUET_SCALE = 0.62;

const MAT = { plain: 0, lily: 1, rose: 2, leaf: 3, paper: 4, satin: 5, metal: 6, bulb: 7, star: 8, needle: 9, bark: 10, snow: 11, gift: 12, wing: 13, pine: 15 };

/* ───────── باقة الورد ───────── */
function bouquetBirth(rnd, delay = 0) {
  return (x, y, z) => TIME.bouquet + delay + 3 * (z + 1.8) / 2.8 + rnd() * 0.4;
}

function buildLily(geo, rnd, origin, axis, spin, size, q) {
  const frame = frameFrom(axis, spin), birth = bouquetBirth(rnd, 0.55);
  const steps = Math.round(40 * q), radial = [0.02], height = [0], angle = [];
  for (let i = 0; i <= steps; i++) {
    angle[i] = rad(24 + 88 * pow(i / steps, 1.25));
    radial[i + 1] = radial[i] + sin(angle[i]) * size / steps;
    height[i + 1] = height[i] + cos(angle[i]) * size / steps;
  }
  for (let k = 0; k < 6; k++) {
    const half = size * (k % 2 ? 0.235 : 0.175), a = k * TAU / 6, ca = cos(a), sa = sin(a);
    geo.sheet(steps, Math.round(16 * q), (s, t) => {
      const u = t * 2 - 1, i = Math.round(s * steps);
      const width = half * pow(max(sin(PI * pow(s, 0.82)), 0), 0.85) + 0.012 * (1 - s);
      const lift = 0.38 * width * u * u + size * 0.032 * pow(abs(u), 2.5) * sin(s * 16 + k * 2.1) * s;
      const r = radial[i] - cos(angle[i]) * lift, y = u * width;
      const z = height[i] + sin(angle[i]) * lift + (k % 2 ? 0.012 : 0);
      return [r * ca - y * sa, r * sa + y * ca, z];
    }, { origin, frame, mat: MAT.lily, birth, tint: [rnd() * 255, 0, 0, 0] });
  }
  for (let k = 0; k < 7; k++) {
    const pistil = k === 6, a = k * TAU / 6 + 0.5, reach = pistil ? 0 : 0.25, tall = pistil ? 0.62 : 0.5, path = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, r = reach * pow(t, 1.5) * size;
      path.push(V.add(origin, toWorld(frame, [cos(a) * r, sin(a) * r, tall * t * size])));
    }
    geo.tube(path, size * (pistil ? 0.02 : 0.012), 7, { color: [200, 218, 150], birth });
    if (pistil) geo.blob(path[14], [size * 0.05, size * 0.05, size * 0.035], 8, 12, { frame, color: [146, 58, 104], birth });
    else geo.blob(path[14], [size * 0.027, size * 0.027, size * 0.085], 9, 10,
      { frame: frameFrom(toWorld(frame, [-sin(a), cos(a), 0.25])), color: [208, 80, 12], birth });
  }
}

function buildRose(geo, rnd, origin, axis, spin, size, light, dark, q) {
  const frame = frameFrom(axis, spin), birth = bouquetBirth(rnd, 0.35), petals = 18;
  for (let k = 0; k < petals; k++) {
    const o = k / (petals - 1), length = size * (0.62 + 0.42 * o), span = 2.5 - 1.55 * o;
    const lean = rad(-6 + 68 * pow(o, 1.1)), base = size * (0.05 + 0.24 * o), turn = k * GOLDEN;
    const wide = max(10, Math.round((16 + 12 * o) * q));
    geo.sheet(Math.round(13 * q), wide, (S, t) => {
      const u = t * 2 - 1, s = (0.1 + 0.9 * S) * (1 - 0.2 * pow(abs(u), 3) + 0.03 * sin(u * 7 + k) * o);
      const curl = pow(clamp((s - 0.72) / 0.28), 2);
      const r = base + length * s * sin(lean) + size * (0.1 * sin(PI * s) + 0.2 * o * curl) + size * 0.03 * u;
      const z = length * s * cos(lean) - size * 0.17 * o * curl, a = turn + u * span;
      return [r * cos(a), r * sin(a), z];
    }, { origin, frame, mat: MAT.rose, color: light, tint: [...dark, 255], phase: o, birth });
  }
}

function buildLeaf(geo, rnd, origin, axis, spin, length, q) {
  const g = rnd();
  geo.sheet(Math.round(14 * q), 6, (s, t) => {
    const u = t * 2 - 1, w = 0.21 * length * sin(PI * pow(s, 0.8));
    return [u * w, 0.35 * length * s * s + 0.05 * abs(u) * length, s * length];
  }, { origin, frame: frameFrom(axis, spin), mat: MAT.leaf, color: [30 + g * 24, 84 + g * 30, 40 + g * 10], birth: bouquetBirth(rnd, 0.3) });
}

function buildBow(geo, center, angle, size, color, birth) {
  const frame = rotZ(angle), opts = { frame, origin: center, mat: MAT.satin, color, birth };
  for (const side of [-1, 1]) {
    geo.sheet(30, 8, (s, t) => {
      const a = s * TAU, v = t * 2 - 1, half = 0.1 + 0.17 * pow(sin(a / 2), 2);
      return V.mul([side * 0.36 * (1 - cos(a)), -0.16 * sin(a) - 0.05, half * v + 0.1 * pow(sin(a / 2), 2) + 0.015 * sin(a * 5) * v], size);
    }, opts);
    geo.sheet(18, 6, (s, t) => {
      const v = t * 2 - 1;
      return V.mul([side * (0.1 + 0.42 * s) + 0.11 * v, -0.1 - 0.08 * sin(s * 5), -s - 0.1 * abs(v) * s], size);
    }, opts);
  }
  geo.blob(V.add(center, toWorld(frame, [0, -0.1 * size, 0])), [size * 0.11, size * 0.11, size * 0.12], 8, 12, { mat: MAT.satin, color, birth });
}

function buildBouquet(q) {
  const geo = new Geo(q < 1 ? 1 << 17 : 1 << 18), rnd = makeRandom(25);
  const center = [0, 0, 0.12], radii = [0.95, 0.95, 0.82], on = (d, k) => V.add(center, V.scale(d, V.sub(radii, [k, k, k])));

  // ورق التغليف: طبقتين بطيّات وأطراف مدببة
  for (let layer = 0; layer < 2; layer++) {
    geo.sheet(Math.round(300 * q), Math.round(38 * q), (t, s) => {
      const a = t * TAU, corner = pow(abs(cos(a * 2.5 + layer * 0.8)), 1.6), fold = sin(a * 10 + s * 2 + layer) + 0.5 * sin(a * 23 + layer * 2);
      const r = 0.16 + (0.97 + 0.06 * layer) * pow(s, 0.95) * (1 + 0.1 * corner * s ** 3) + 0.018 * fold * s + 0.012 * layer;
      return [r * cos(a), r * sin(a), -1.15 + 1.08 * s + (0.2 - 0.12 * layer) * corner * s ** 4 - 0.05 * layer * s];
    }, { mat: MAT.paper, color: layer ? [222, 128, 160] : [232, 148, 176], tint: [255, 0, 0, 0], birth: bouquetBirth(rnd) });
  }
  geo.sheet(Math.round(150 * q), Math.round(16 * q), (t, s) => {
    const a = t * TAU, r = 0.16 + 0.25 * pow(s, 0.7) - 0.05 * s ** 4 + 0.025 * sin(a * 13) * s;
    return [r * cos(a), r * sin(a), -1.15 - 0.6 * s - 0.04 * abs(sin(a * 6)) * s ** 3];
  }, { mat: MAT.paper, color: [240, 136, 168], birth: bouquetBirth(rnd) });
  geo.sheet(48, 4, (t, s) => [0.19 * cos(t * TAU), 0.19 * sin(t * TAU), -1.205 + 0.11 * s], { mat: MAT.satin, color: [250, 246, 248], birth: bouquetBirth(rnd) });
  buildBow(geo, [0, -0.18, -1.14], 0, 0.46, [252, 248, 250], bouquetBirth(rnd, 0.25));
  geo.blob(center, V.mul(radii, 0.8), 40, 60, { mat: MAT.plain, color: [16, 40, 22], birth: bouquetBirth(rnd, 0.2) });

  // الليليوم أول، والورد يعبّي الفراغات
  const dir = (az, el) => [cos(rad(az)) * cos(rad(el)), sin(rad(az)) * cos(rad(el)), sin(rad(el))];
  const lilies = [];
  for (let i = 0; i < 6; i++) lilies.push(dir(-90 + i * 60, 24));
  for (let i = 0; i < 3; i++) lilies.push(dir(-60 + i * 120, 60));
  lilies.forEach((d, i) => buildLily(geo, rnd, on(d, 0.07), V.add(d, [0, 0, 0.12]), i * 1.3 + 0.26, 0.55, q));

  const tones = [[[240, 146, 156], [120, 34, 54]], [[255, 228, 178], [158, 100, 44]], [[230, 112, 130], [104, 24, 44]]];
  const spots = [], sphere = (n) => Array.from({ length: n }, (_, i) => {
    const z = 1 - 2 * (i + 0.5) / n, r = sqrt(1 - z * z);
    return [r * cos(GOLDEN * (i + 0.5)), r * sin(GOLDEN * (i + 0.5)), z];
  });
  for (const d of sphere(150)) {
    if (d[2] < -0.42 || lilies.some((l) => V.dot(d, l) > cos(rad(19))) || spots.some((p) => V.dot(d, p) > cos(rad(25)))) continue;
    buildRose(geo, rnd, on(d, 0.17), d, spots.length * 2.1, 0.255, ...tones[spots.length % 3], q);
    spots.push(d);
  }
  sphere(130).forEach((d, k) => {
    if (d[2] > -0.2) buildLeaf(geo, rnd, on(d, 0.22), V.add(d, [rnd.normal() * 0.35, rnd.normal() * 0.35, rnd.normal() * 0.35]), k * 1.7, 0.37, q);
  });
  return geo;
}

/* ───────── الشجرة ───────── */
const treeRadiusAt = (t) => CONFIG.treeRadius * pow(1 - t, 0.9) * (1 - 0.24 * ((t * 8) % 1)) + 0.05;

function buildTree(q) {
  const geo = new Geo(q < 1 ? 1 << 17 : 1 << 18), rnd = makeRandom(77), H = CONFIG.treeHeight, R = CONFIG.treeRadius;
  const birth = (delay = 0) => (x, y, z) => TIME.tree + delay + 3.9 * clamp(z / (BASE_Z + H)) + rnd() * 0.45;

  // اللمبات أول، عشان نورها ينعكس على الإبر القريبة
  const colors = [[255, 178, 72], [255, 38, 32], [40, 255, 96], [58, 124, 255], [255, 58, 170]], bulbs = [];
  const spiral = (u) => {
    const t = 0.02 + 0.93 * (1 - pow(1 - u, 0.65)), a = u * 8 * TAU, r = R * pow(1 - t, 0.9) * 0.97 + 0.08;
    return [r * cos(a), r * sin(a), BASE_Z + t * H - 0.2 * r];
  };
  for (let i = 0; i < CONFIG.lights; i++) {
    const p = spiral(1 - pow(1 - (i + 0.5) / CONFIG.lights, 0.6)), color = colors[i % 5], phase = rnd();
    bulbs.push({ p, color, phase });
    const when = TIME.tree + 0.8 + 3.9 * p[2] / (BASE_Z + H);
    geo.blob(p, [0.03, 0.03, 0.044], 7, 9, { mat: MAT.bulb, color, phase, birth: () => when + rnd() * 0.3 });
    geo.blob([p[0], p[1], p[2] - 0.045], [0.017, 0.017, 0.02], 4, 7, { color: [24, 48, 28], birth: () => when });
  }
  const wire = Array.from({ length: 1000 }, (_, i) => spiral(i / 999));
  geo.tube(wire, 0.006, 4, { color: [18, 44, 24], birth: birth(0.3) });

  // الأغصان ثم الإبر
  const segments = [];
  for (let i = 0; i < CONFIG.branches; i++) {
    const t = 1 - pow(1 - (i + 0.5) / CONFIG.branches, 0.62), a = i * GOLDEN + rnd.normal() * 0.12, len = treeRadiusAt(t) * rnd.range(0.9, 1.08);
    const out = [cos(a), sin(a), 0], side = [-sin(a), cos(a), 0];
    const at = (u) => [out[0] * len * u, out[1] * len * u, BASE_Z + t * H + len * (0.2 * u * u - 0.42 * u)];
    for (let s = 0; s < 6; s++) segments.push([at(s / 6), at((s + 1) / 6)]);
    for (let u = 0.28; u < 0.97; u += 0.115) for (const sg of [-1, 1]) {
      const way = V.add(V.add(V.mul(out, 0.75), V.mul(side, 0.8 * sg)), [0, 0, rnd.range(-0.2, 0.08)]), p = at(u);
      segments.push([p, V.add(p, V.mul(way, len * 0.4 * (1.08 - u) + 0.05))]);
    }
  }
  const density = 125 * (q < 1 ? 0.42 : 1), half = q < 1 ? 0.0095 : 0.0062, birthNeedle = birth();
  for (const [a, b] of segments) {
    const d = V.sub(b, a), len = V.len(d), axis = V.mul(d, 1 / len), count = max(3, floor(len * density));
    const u = V.norm(V.cross(axis, [0, 0, 1])), w = V.cross(axis, u);
    // أقرب لمبة لهذا الغصن
    const middle = V.mix(a, b, 0.6), near = bulbs.filter((k) => V.len(V.sub(k.p, middle)) < 0.42);
    for (let i = 0; i < count; i++) {
      const p = V.add(a, V.mul(d, rnd())), f = rnd() * TAU, radial = V.add(V.mul(u, cos(f)), V.mul(w, sin(f)));
      const size = rnd.range(0.07, 0.125), tip = V.add(p, V.mul(V.add(V.mul(axis, 0.7), V.mul(radial, 0.72)), size));
      const side = V.mul(V.norm(V.cross(axis, radial)), half);
      const outer = clamp(Math.hypot(p[0], p[1]) / (R * clamp(1 - (p[2] - BASE_Z) / H, 0.04, 1.1))), depth = 0.42 + 0.6 * pow(outer, 1.5), g = rnd();
      let color = [mix(12, 50, g) * depth, mix(62, 142, g) * depth, mix(30, 64, g) * depth];
      if (radial[2] > 0 && rnd() < 0.3 * clamp(outer - 0.5)) color = [226, 236, 250];
      const n = V.norm([radial[0] + p[0] * 0.5, radial[1] + p[1] * 0.5, radial[2] + 0.35]);
      let tint = [0, 0, 0, 0], phase = 0, best = 0.30;
      for (const k of near) {
        const dist = V.len(V.sub(k.p, tip));
        if (dist < best) { best = dist; phase = k.phase; tint = [...k.color, 255 * pow(1 - dist / 0.30, 1.8)]; }
      }
      if (geo.cells >= geo.cap) geo.alloc(geo.cap * 2);
      const v = geo.cells++ * 4, when = birthNeedle(0, 0, p[2]), thin = V.mul(side, 0.3);
      [[V.sub(p, side), 0, 0], [V.sub(tip, thin), 1, 0], [V.add(p, side), 0, 1], [V.add(tip, thin), 1, 1]].forEach(([c, s, t], k) =>
        geo.vertex(v + k, c[0], c[1], c[2], n[0], n[1], n[2], color, phase, s, t, when, MAT.needle, tint));
    }
  }
  geo.sheet(16, 40, (t, s) => {
    const r = 0.17 * (1 - s) + 0.015, a = t * TAU;
    return [r * cos(a), r * sin(a), s * (BASE_Z + H * 0.95)];
  }, { mat: MAT.bark, color: [104, 66, 42], birth: birth() });

  // الكرات
  const balls = [[206, 14, 28], [244, 172, 52], [214, 220, 232], [24, 74, 204], [222, 48, 132], [18, 128, 76]];
  for (let i = 0; i < CONFIG.ornaments; i++) {
    const t = 1 - pow(1 - (i + 0.5) / CONFIG.ornaments * 0.93, 0.6), a = i * GOLDEN + 0.7, r = treeRadiusAt(t);
    const size = 0.1 * rnd.range(0.82, 1.18) * (1.1 - 0.45 * t), when = TIME.tree + 0.9 + 3.9 * t;
    const c = [r * cos(a), r * sin(a), BASE_Z + t * H - 0.24 * r - 0.07], born = () => when + rnd() * 0.4;
    geo.blob(c, [size, size, size], Math.round(18 * q), Math.round(26 * q), { mat: MAT.metal, color: balls[i % 6], birth: born });
    geo.blob([c[0], c[1], c[2] + size * 1.05], [size * 0.24, size * 0.24, size * 0.2], 5, 10, { mat: MAT.metal, color: [240, 190, 90], birth: born });
  }

  // النجمة
  const top = [0, 0, BASE_Z + H + 0.27];
  for (let i = 0; i < 10; i++) for (const y of [-0.1, 0.1]) {
    const corner = (k) => { const a = PI / 2 + k * TAU / 10, r = k % 2 ? 0.15 : 0.36; return [cos(a) * r, 0, sin(a) * r]; };
    const a = corner(i), b = corner(i + 1), m = [0, y, 0];
    geo.sheet(8, 6, (s, t) => V.mix(m, V.mix(a, b, t), max(s, 0.001)), { origin: top, mat: MAT.star, color: [255, 186, 66], birth: () => TIME.star + rnd() * 0.5 });
  }
  return geo;
}

/* ───────── الأرض والهدايا والغابة ───────── */
const groundHeight = (x, y) => {
  const r = Math.hypot(x, y);
  return smoothstep(3, 9, r) * (0.28 * sin(x * 0.7 + 1) * cos(y * 0.6) + 0.18) + smoothstep(12, 34, r) * (1.1 + 0.9 * sin(x * 0.21) + 0.6 * cos(x * 0.37 + 2)) * smoothstep(-6, 12, y);
};

function buildBox(geo, center, size, turn, opts) {
  const frame = rotZ(turn);
  for (let ax = 0; ax < 3; ax++) for (const sign of [-1, 1]) {
    const [i, j] = [0, 1, 2].filter((k) => k !== ax), cells = (k) => max(2, Math.round(size[k] / 0.05));
    geo.sheet(cells(i), cells(j), (s, t) => {
      const p = [0, 0, 0];
      p[ax] = sign * size[ax] / 2; p[i] = (s - 0.5) * size[i]; p[j] = (t - 0.5) * size[j];
      return p;
    }, { ...opts, origin: center, frame });
  }
}

function buildLand(q) {
  const geo = new Geo(1 << 16), rnd = makeRandom(9);
  geo.sheet(Math.round(110 * q), Math.round(180 * q), (s, t) => {
    const r = 0.01 + 42 * s * s, a = t * TAU, x = r * cos(a), y = r * sin(a);
    return [x, y, groundHeight(x, y)];
  }, { mat: MAT.snow, color: [226, 234, 250], birth: (x, y) => TIME.move + 0.3 + min(Math.hypot(x, y) * 0.09, 1.6) });

  for (let i = 0; i < 150; i++) {                    // أشجار بعيدة في الضباب
    const a = rnd.range(-0.35, PI + 0.35), r = rnd.range(11, 32), x = r * cos(a), y = r * sin(a) + 1, h = rnd.range(1.4, 3.6), z = groundHeight(x, y) - 0.1;
    for (let k = 0; k < 5; k++) {
      const w = h * 0.24 * (1 - k * 0.17), low = z + h * (0.1 + k * 0.17), turn = rnd() * TAU;
      geo.sheet(3, 12, (s, t) => {
        const b = t * TAU + turn, e = w * (1 - s) * (1 + 0.12 * sin(b * 6));
        return [x + e * cos(b), y + e * sin(b), low + s * h * 0.3 - (1 - s) * 0.04 * sin(b * 6) * h * 0.3];
      }, { mat: MAT.pine, color: [20, 46, 44], birth: () => TIME.move + 1 });
    }
  }
  return geo;
}

function buildGifts() {
  const geo = new Geo(1 << 15), rnd = makeRandom(5);
  const gifts = [
    [-126, 1.95, [0.72, 0.62, 0.5], [196, 18, 30], [252, 204, 96], [255, 214, 120], 0],
    [-92, 2.15, [0.52, 0.5, 0.38], [16, 112, 60], [226, 30, 42], [230, 240, 230], 2],
    [-60, 1.95, [0.6, 0.55, 0.6], [30, 70, 170], [246, 246, 250], [150, 190, 255], 2],
    [-152, 2.35, [0.44, 0.44, 0.42], [240, 232, 216], [210, 22, 38], [210, 22, 38], 1],
    [-108, 2.75, [0.36, 0.36, 0.28], [132, 36, 124], [252, 204, 96], [240, 170, 230], 3],
    [150, 2.2, [0.6, 0.5, 0.7], [16, 112, 60], [252, 204, 96], [252, 204, 96], 0],
    [60, 2.1, [0.6, 0.6, 0.45], [196, 18, 30], [246, 246, 250], [255, 255, 255], 1]];
  gifts.forEach(([deg, dist, [w, d, h], color, ribbon, accent, pattern], i) => {
    const a = rad(deg), x = dist * cos(a), y = dist * sin(a), turn = 0.5 + i * 0.7;
    const birth = (px, py, z) => 13 + i * 0.22 + z + rnd() * 0.3;
    const paper = { mat: MAT.gift, color, tint: [...accent, pattern], birth }, silk = { mat: MAT.satin, color: ribbon, birth };
    buildBox(geo, [x, y, h * 0.41], [w, d, h * 0.82], turn, paper);
    buildBox(geo, [x, y, h * 0.89], [w * 1.07, d * 1.07, h * 0.22], turn, paper);
    buildBox(geo, [x, y, h * 0.503], [w * 1.082, 0.085, h * 1.006], turn, silk);
    buildBox(geo, [x, y, h * 0.503], [0.085, d * 1.082, h * 1.006], turn, silk);
    buildBow(geo, [x, y, h + 0.05], turn * 0.4, 0.34, ribbon, () => 13.6 + i * 0.22 + rnd() * 0.3);
  });
  return geo;
}

/* ───────── الفراشة ───────── */
function buildButterfly() {
  const geo = new Geo(1 << 13);
  for (const side of [-1, 1]) {
    geo.sheet(44, 16, (t, S) => {
      const a = mix(-0.12, 1.12, t), s = 0.06 + 0.94 * S, r = (0.72 + 0.38 * pow(max(sin(a * 1.75 + 0.2), 0), 3)) * (1 + 0.02 * sin(a * 38));
      return [side * (0.05 + s * r * cos(a)), s * r * sin(a) + 0.05, 0.012];
    }, { mat: MAT.wing, tint: [255, 0, 0, 0] });
    geo.sheet(44, 16, (t, S) => {
      const a = mix(-1.45, 0.05, t), s = 0.06 + 0.94 * S, r = 0.74 * (0.8 + 0.25 * sin(-a * 2 + 0.1)) * (1 + 0.035 * sin(a * 30));
      return [side * (0.05 + s * r * cos(a)), s * r * sin(a) + 0.05, 0];
    }, { mat: MAT.wing, tint: [0, 0, 0, 0] });
    const feeler = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [side * (0.02 + 0.2 * t * t + 0.05 * t), 0.38 + 0.28 * t, 0.02 + 0.08 * t]; });
    geo.tube(feeler, (s) => 0.008 + 0.012 * pow(s, 8), 5, { color: [40, 32, 32] });
  }
  geo.blob([0, 0.05, 0.02], [0.05, 0.36, 0.05], 14, 12, { color: [46, 38, 38] });
  return geo;
}

/* ───────── نقاط: ثلج وغبار وألعاب نارية ───────── */
function buildSnow(q) {
  const rnd = makeRandom(3), n = Math.round(CONFIG.snowflakes * (q < 1 ? 0.5 : 1)), d = new Float32Array(n * 8);
  for (let i = 0; i < n; i++)
    d.set([rnd.range(-11, 11), rnd.range(-13, 14), rnd.range(0, 10), rnd.range(0.3, 0.95), rnd() * TAU, rnd.range(0.016, 0.042), rnd.range(TIME.tree, TIME.tree + 4), 0], i * 8);
  return d;
}
function buildDust(q) {
  const rnd = makeRandom(4), n = Math.round(60000 * (q < 1 ? 0.4 : 1)), d = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) {
    const k = pow(rnd(), 1.5);
    d.set([rnd.normal() * k, rnd.normal() * k, rnd.normal() * k, rnd.range(0.05, TIME.end - 0.7), rnd.range(0.5, 2), rnd(), rnd(), rnd.range(0.012, 0.03)], i * 8);
  }
  return d;
}
function buildSparks(q) {
  const rnd = makeRandom(8), n = q < 1 ? 260 : 520, trail = 9, d = new Float32Array(n * trail * 8);
  for (let i = 0, k = 0; i < n; i++) {
    const dir = V.norm([rnd.normal(), rnd.normal(), rnd.normal()]), r = [rnd(), rnd(), rnd(), rnd()];
    for (let t = 0; t < trail; t++) d.set([...dir, t / trail, ...r], k++ * 8);
  }
  return d;
}

/* ───────── الكاميرا والحركة ───────── */
const FOV = rad(36);
const CAMERA = [ // الوقت، مكان الكاميرا، وين تطالع
  [0, [0, -12.4, 3.7], [0, -5, 2.62]], [5.2, [0, -11.8, 4.0], [0, -5, 2.62]],
  [7.0, [0.25, -8.35, 4.35], [0, -5.6, 3.22]], [7.9, [-0.2, -8.25, 4.35], [0, -5.6, 3.22]],
  [9.4, [0, -12.2, 4.0], [0, -4, 2.8]], [11.4, [0, -13.9, 3.7], [0, 0, 3.42]]];

function cameraAt(t, view) {
  let eye = CAMERA[5][1], target = CAMERA[5][2];
  for (let i = 0; i < 5; i++) if (t < CAMERA[i + 1][0]) {
    const k = smoothstep(CAMERA[i][0], CAMERA[i + 1][0], t);
    eye = V.mix(CAMERA[i][1], CAMERA[i + 1][1], k); target = V.mix(CAMERA[i][2], CAMERA[i + 1][2], k);
    break;
  }
  const room = view.aspect * (1 - abs(view.shift[0]));     // الشاشات الضيقة: نبعد الكاميرا
  const fit = max(1, mix(1.5 / (2.24 * room), 3.25 / (4.52 * room), smoothstep(TIME.move, 11.4, t)));
  return { eye: V.add(target, V.mul(V.sub(eye, target), fit)), target };
}

const bouquetMatrix = (t) => {
  const k = smoothstep(TIME.move, TIME.move + 2.2, t), p = V.mix(BOUQUET_START, BOUQUET_END, k);
  return M4.model([p[0], p[1], p[2] + 0.5 * sin(PI * k)], mix(1, BOUQUET_SCALE, k), 0.45 * (t - 7.4));
};

const idlePath = (t) => {
  const a = 0.55 * (t - TIME.end);
  return [2.5 * sin(a + 1.2), -2.4 + 0.5 * cos(a * 1.7), 3.5 + 1.1 * sin(a * 1.3 + 0.8)];
};

/* مسار الفراشة: حول الباقة، ثم حول الشجرة، ثم فوق الكتابة */
function butterflyPath(view, title, rtl) {
  const pts = [], cam = cameraAt(99, view);
  const inv = M4.invert(M4.mul(M4.perspective(FOV, view.aspect, 0.3, 90, ...view.shift), M4.lookAt(cam.eye, cam.target)));
  for (let i = 0; i < 200; i++) {
    const t = i * 0.1;
    let p;
    if (t < TIME.bouquet) p = V.mix([-5.2, -6, 3.2], [-0.9, -5.7, 1.2], t / TIME.bouquet);
    else if (t < 5.2) {
      const k = (t - TIME.bouquet) / 4, a = -2.4 + k * 2.1 * TAU, r = 0.85 + 0.65 * sin(k * PI * 0.6);
      p = V.add(BOUQUET_START, [r * cos(a), r * sin(a), -1.6 + 2.75 * k]);
    } else if (t < 9) p = [1.35 + 0.15 * sin(t * 2), -5.3, 4.1 + 0.12 * sin(t * 3.1)];
    else if (t < TIME.tree) p = [2.1, -1, 0.7];
    else if (t < TIME.star) {
      const k = (t - TIME.tree) / (TIME.star - TIME.tree), a = -0.5 + k * 3 * TAU, r = 2.15 * (1 - k) + 0.3;
      p = [r * cos(a), r * sin(a), 0.6 + 5.2 * k];
    } else if (t < 18.1) {
      const k = clamp((t - TIME.title) / 2.4), x = (rtl ? -1 : 1) * (-0.93 + 1.9 * k);
      const far = M4.project(inv, [title.x + title.w * x, title.y + 0.35 * title.h * sin(k * 26), 0.5]);
      p = V.add(cam.eye, V.mul(V.norm(V.sub(far, cam.eye)), 9));
    } else p = idlePath(t);
    pts.push(p);
  }
  const out = new Float32Array(600), w = [1, 2, 3, 2, 1];
  for (let i = 0; i < 200; i++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (let k = -2; k <= 2; k++) s += w[k + 2] * pts[clamp(i + k, 0, 199)][c];
    out[i * 3 + c] = s / 9;
  }
  return out;
}
const samplePath = (path, t) => {
  const x = clamp(t / 0.1, 0, 198.99), i = floor(x), f = x - i;
  return [0, 1, 2].map((c) => mix(path[i * 3 + c], path[i * 3 + 3 + c], f));
};
