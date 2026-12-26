"use strict";
/* كود كرت الشاشة (GLSL): الخامات، الظلال، السماء، التوهج */

const GLSL_NOISE = `
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash1(p), hash1(p + 17.17)); }
vec3 hash3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * vec3(43758.5453, 22578.1459, 19642.3490)) * 2. - 1.; }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float sq(float x) { return x * x; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 C(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
`;

const SH = {};

SH.meshVS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol;
layout(location=3) in vec2 aUv; layout(location=4) in vec2 aBM; layout(location=5) in vec4 aTint;
uniform mat4 uVP, uM; uniform vec3 uPath[200]; uniform float uT, uFlap; uniform int uFly;
out vec3 vP, vN; out vec4 vCol, vTint; out vec2 vUv; out float vFresh; flat out int vMat; out vec3 vLocal;
${GLSL_NOISE}
vec3 path(float t) { float x = clamp(t / .1, 0., 198.9); int i = int(x); return mix(uPath[i], uPath[i + 1], x - float(i)); }
void main() {
  float birth = aBM.x / 2000., age = uT - birth; vMat = int(aBM.y + .5);
  vec3 local = aPos, n = aNrm.xyz; vFresh = 0.; vLocal = aPos;
  if (uFly == 0 && vMat == 13) {
    float s = sign(local.x), c = cos(uFlap), d = sin(uFlap);
    local = vec3(local.x * c, local.y, local.z + abs(local.x) * d); n = normalize(vec3(-s * d, 0., c));
  }
  vec3 p = (uM * vec4(local, 1.)).xyz; vN = normalize(mat3(uM) * n);
  if (uFly == 1) {
    if (age < 0.) { gl_Position = vec4(2., 2., 2., 1.); vP = p; vCol = aCol; vTint = aTint; vUv = aUv; return; }
    float k = age / 1.15;
    if (k < 1.) {
      float e = 1. - pow(1. - k, 3.); vec3 h = hash3(float(gl_VertexID >> 2) * .137);
      vec3 from = path(birth) + normalize(h) * dot(h, h) * .22;
      p = mix(from, p, e) + h.zxy * .8 * e * (1. - e); vFresh = 1. - k;
    }
  } else if (uFly == 2) { float k = clamp(age / 1.4, 0., 1.); vFresh = 1. - k; }
  vP = p; vCol = aCol; vTint = aTint; vUv = aUv;
  gl_Position = uVP * vec4(p, 1.);
}`;

SH.shadowFS = `void main() {}`;

/* السماء مشتركة بين الخلفية والضباب */
const GLSL_SKY = `
const vec3 MOON = vec3(.352, .922, .158);
vec3 skyBase(vec3 d) {
  float h = clamp(d.z, 0., 1.);
  vec3 c = mix(vec3(.013, .024, .070), vec3(.0015, .004, .018), smoothstep(0., .42, h));
  float m = max(dot(d, normalize(MOON)), 0.);
  return c + vec3(.10, .13, .20) * pow(m, 90.) * .35 + vec3(.05, .07, .12) * pow(m, 9.) * .16;
}`;

SH.meshFS = `
in vec3 vP, vN; in vec4 vCol, vTint; in vec2 vUv; in float vFresh; flat in int vMat; in vec3 vLocal;
uniform vec3 uEye, uKey, uFlash; uniform mat4 uLVP; uniform sampler2DShadow uShadow;
uniform float uT, uNight, uTree, uShadowPx; uniform int uTaps;
out vec4 o;
${GLSL_NOISE}${GLSL_SKY}
float shadow(vec3 n) {
  vec4 q = uLVP * vec4(vP + n * .018, 1.);
  if (max(abs(q.x), max(abs(q.y), abs(q.z))) > .995) return 1.;
  vec3 s = q.xyz * .5 + .5; float a = ign(gl_FragCoord.xy) * 6.283, sum = 0.;
  for (int i = 0; i < uTaps; i++) {
    float r = sqrt((float(i) + .5) / float(uTaps)), t = a + float(i) * 2.39996;
    sum += texture(uShadow, vec3(s.xy + vec2(cos(t), sin(t)) * r * uShadowPx, s.z - .0007));
  }
  return sum / float(uTaps);
}
vec3 env(vec3 r) {
  vec3 c = mix(vec3(.16, .20, .32), vec3(.02, .035, .09), smoothstep(-.15, .15, r.z));
  c += vec3(.10, .16, .30) * smoothstep(.1, 1., r.z);
  c += vec3(5.5, 4.7, 3.8) * smoothstep(.93, .965, dot(r, uKey));
  c += vec3(1.1, 1.5, 2.4) * smoothstep(.94, .975, dot(r, normalize(vec3(.85, -.45, .28))));
  vec2 g = vec2(atan(r.y, r.x) * 5., r.z * 7.); float d = length(fract(g) - .5);
  vec3 dots = .5 + .5 * cos(6.283 * (hash1(floor(g)) + vec3(0., .33, .67)));
  return c + dots * dots * 1.6 * smoothstep(.16, .04, d) * uTree;
}
void main() {
  vec3 v = normalize(uEye - vP), n = dot(vN, vN) < 1e-5 ? v : normalize(vN);
  if (dot(n, v) < 0.) n = -n;
  vec3 base = lin(vCol.rgb), emit = vec3(0.), sheen = vec3(0.);
  float gloss = .15, power = 24., trans = 0., metal = 0., ao = 1.;

  if (vMat == 1) {                                     // بتلة ليليوم
    float s = vUv.x, u = vUv.y * 2. - 1., seed = vTint.r * 97.;
    float ripple = noise(vec2(s * 9., u * 3.) + seed) - .5;
    float edge = max(smoothstep(.50, .96, abs(u) + ripple * .16), smoothstep(.80, .99, s + ripple * .06));
    base = mix(C(226., 26., 118.), C(243., 92., 164.), smoothstep(.2, .95, s));
    base = mix(base, C(176., 4., 74.), exp(-sq(u / .09)) * (1. - s) * .9);
    base *= .90 + .14 * sin(u * 46. + ripple * 5.) * (1. - abs(u));
    base = mix(base, C(255., 238., 246.), edge);
    base = mix(base, C(206., 222., 138.), 1. - smoothstep(.04, .23, s));
    vec2 g = vec2(s * 17., u * 5.5) + seed, id = floor(g), q = fract(g) - .5 - (hash2(id) - .5) * .5;
    float dotSize = mix(.10, .26, hash1(id + 3.)) * step(.32, hash1(id + 9.));
    float zone = smoothstep(.12, .2, s) * smoothstep(.74, .6, s) * smoothstep(.72, .5, abs(u));
    base = mix(base, C(112., 0., 40.), smoothstep(dotSize, dotSize - .07, length(q * vec2(1., 1.15))) * zone * .92);
    trans = .55; gloss = .22; power = 34.;
    float dew = smoothstep(.985, 1., hash1(floor(vec2(s * 60., u * 26.)) + seed)); gloss += dew * 2.2 * (1. - vFresh);
    ao = .55 + .45 * smoothstep(0., .3, s);
  } else if (vMat == 2) {                              // بتلة وردة
    float s = vUv.x, u = vUv.y * 2. - 1.;
    float tone = pow(smoothstep(.28, 1., s), 1.35) * (.62 + .34 * vCol.a) + .22 * smoothstep(.90, 1., s);
    base = mix(lin(vTint.rgb), base, clamp(tone, 0., 1.1));
    base *= .97 + .025 * sin(u * 34. + sin(s * 9.) * 2.) + .05 * (noise(vec2(u * 14., s * 5.)) - .5);
    trans = .38; gloss = .07; power = 14.; ao = .50 + .50 * smoothstep(.15, .85, s);
    sheen = base * .35;
  } else if (vMat == 3) {                              // ورقة خضراء
    float s = vUv.x, u = vUv.y * 2. - 1.;
    float vein = exp(-sq(u / .05)) + .45 * smoothstep(.85, 1., sin((s * 16. - abs(u) * 5.) * 3.));
    base = mix(base, C(120., 168., 96.), vein * .5); trans = .35; gloss = .35; power = 30.;
  } else if (vMat == 4) {                              // ورق التغليف
    base *= .93 + .10 * noise(vLocal.xz * 60.) * noise(vLocal.yz * 45.);
    base = mix(base, C(255., 222., 232.), vTint.r * smoothstep(.962, .972, vUv.y));
    trans = .30; gloss = .16; power = 18.; sheen = base * .25;
  } else if (vMat == 5) { gloss = .7; power = 42.; sheen = base * .5; trans = .15; }   // ساتان
  else if (vMat == 6) { metal = .88; gloss = .8; power = 120.; }                      // كرة لامعة
  else if (vMat == 7) {                                // لمبة
    float blink = .55 + .45 * sin(uT * 2.4 + vCol.a * 6.283);
    float core = pow(max(dot(n, v), 0.), 1.5); emit = (base * 3.0 + vec3(.45) * core * core) * (.22 + blink * 1.1); base *= .2;
  } else if (vMat == 8) { metal = .9; gloss = 1.; power = 60.; emit = base * (1.25 + .25 * sin(uT * 2.)); }
  else if (vMat == 9) {                                // إبر الصنوبر
    float blink = .55 + .45 * sin(uT * 2.4 + vCol.a * 6.283);
    base *= (.65 + .6 * vUv.x) * 1.75; trans = .3; gloss = .16; power = 16.;
    emit = lin(vTint.rgb) * base * 9. * vTint.a * (.25 + blink * 1.1) + lin(vTint.rgb) * vTint.a * vTint.a * .06 * blink;
  } else if (vMat == 10) base *= .55 + .7 * noise(vec2(vUv.y * 40., vUv.x * 18.));
  else if (vMat == 12) {                               // ورق الهدايا
    vec2 w = vLocal.xy * 0. + vUv; float k = vTint.a * 255.; vec2 g = w * 6.; float p = 0.;
    if (k < .5) p = smoothstep(.17, .13, length(fract(g) - .5));
    else if (k < 1.5) p = smoothstep(.45, .5, abs(fract((w.x + w.y) * 5.) - .5) * 2.);
    else if (k < 2.5) { vec2 q = fract(g * .8) - .5; float a = atan(q.y, q.x), r = length(q);
      p = smoothstep(.03, .0, abs(sin(a * 3.)) * r - .012) * step(r, .34); }
    else if (k < 3.5) p = smoothstep(.45, .55, fract(w.y * 6. + abs(fract(w.x * 5.) - .5)));
    base = mix(base, lin(vTint.rgb), p * .8); gloss = .4; power = 50.; sheen = base * .15;
    vec2 e = min(vUv, 1. - vUv); ao = 1.; gloss += .5 * smoothstep(.02, .0, min(e.x, e.y));
  } else if (vMat == 13) {                             // جناح الفراشة
    float s = vUv.y, a = vUv.x; bool fore = vTint.r > .5;
    base = mix(C(120., 224., 255.), C(12., 82., 226.), smoothstep(.12, .85, s));
    base *= 1. - .6 * smoothstep(.12, .02, abs(sin(a * (fore ? 11. : 13.) + .4))) * smoothstep(.1, .3, s);
    float rim = smoothstep(.78, .88, s + .03 * sin(a * 40.)); base = mix(base, C(6., 8., 24.), rim);
    float spot = smoothstep(.30, .18, length(vec2(fract(a * 11.) - .5, (s - .935) * 9.)));
    base = mix(base, vec3(.9, .96, 1.), spot); emit = base * (.28 + .3 * sq(1. - abs(dot(n, v)))); trans = .5; gloss = .3;
  } else if (vMat == 15) {                             // أشجار بعيدة
    float s = smoothstep(.25, .8, n.z + .5 * noise(vP.xy * 5. + vP.z * 6.) - .1); base = mix(base, vec3(.62, .70, .85), s * .8); gloss = 0.;
  } else if (vMat == 11) {                             // الثلج على الأرض
    vec2 g = vP.xy; float far = smoothstep(4., 16., length(g));
    vec2 d = vec2(fbm(g * 2.2 + .15) - fbm(g * 2.2), fbm(g * 2.2 + vec2(0., .15)) - fbm(g * 2.2)) * .9
           + (hash2(floor(g * 70.)) - .5) * .10 * (1. - far);
    n = normalize(n - vec3(d, 0.) * (1. - far * .6)); gloss = .05; power = 10.;
    float glit = step(.9965, hash1(floor(g * 46.))) * pow(max(sin(hash1(floor(g * 46.) + 5.) * 60. + dot(v, vec3(37., 21., 29.)) + uT * .6), 0.), 9.);
    emit = vec3(.9, 1., 1.25) * glit * 1.5 * (1. - far);
    ao = 1. - .55 * exp(-dot(g, g) * .55);
  }

  float ndl = dot(n, uKey), sh = shadow(n);
  vec3 key = vec3(1.18, 1.04, .90) * mix(1., .36, uNight), h = normalize(uKey + v);
  float diff = max((ndl + .12) / 1.12, 0.) * sh, fres = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 light = mix(vec3(.10, .095, .13), vec3(.15, .19, .30), n.z * .5 + .5) * ao * mix(1., .55, uNight);
  light += key * diff;
  light += key * trans * max(-ndl, 0.) * (.45 + .55 * sh);
  light += mix(1., .5, uNight) * vec3(.13, .18, .30) * max(dot(n, normalize(vec3(.85, -.35, .2))), 0.);
  light += mix(1., .7, uNight) * vec3(.26, .34, .55) * max(dot(n, normalize(vec3(.2, .9, .5))), 0.) * ao;
  if (vMat != 9) {                                     // نور الشجرة على اللي حولها
    vec3 t = vec3(vP.xy * .28, 1.7) - vP; float d2 = dot(t, t);
    light += vec3(1.25, .62, .26) * uTree * (.35 + .65 * max(dot(n, normalize(t)), 0.)) * 2.1 / (1.8 + d2) * (vMat == 11 ? 1.5 : 1.);
  }
  light += uFlash * (.4 + .6 * max(dot(n, normalize(vec3(0., .8, .6))), 0.));
  if (vMat == 11 || vMat == 15) light *= .60;
  if (vMat == 9) light += vec3(.20, .17, .12) * uTree;
  vec3 col = base * light * (1. - metal * .75);
  col += (key * sh * pow(max(dot(n, h), 0.), power) * gloss + sheen * fres * .8) * mix(vec3(1.), base * 1.6, metal);
  if (metal > 0.) { vec3 e = env(reflect(-v, n)); col += e * mix(base, vec3(1.), fres * .7) * metal * (.35 + .65 * sh); }
  col += emit;
  if (vMat == 11 || vMat == 15) {
    float r = length(vP.xy); vec3 d = normalize(vP - uEye);
    col = mix(col, skyBase(vec3(d.xy, max(d.z, 0.))), smoothstep(8., 34., r) * .96) * (1. - vFresh) * (1. - vFresh) * uNight;
  } else col = mix(col, vec3(.45, .66, 1.25) * 1.3, vFresh * vFresh * .75);
  o = vec4(min(col, vec3(40.)), 1.);
}`;

SH.screenVS = `
out vec2 uv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

SH.skyFS = `
in vec2 uv; out vec4 o; uniform mat4 uInv; uniform vec3 uEye, uFlash; uniform float uT, uNight, uAspect; uniform vec2 uShift;
${GLSL_NOISE}${GLSL_SKY}
float curtain(vec2 p, float t) {
  float w = fbm(vec2(p.x * 1.3 + t * .05, t * .04)) * 1.4 + .35 * sin(p.x * 2.1 + t * .11);
  float y = p.y - w * .16, rays = .45 + .55 * noise(vec2(p.x * 26. + w * 9., t * .35));
  return smoothstep(.0, .035, y) * exp(-y * 9.) * rays;
}
void main() {
  vec4 q = uInv * vec4(uv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz / q.w - uEye);
  vec3 c = skyBase(vec3(d.xy, max(d.z, 0.)));
  vec2 a = vec2(atan(d.x, d.y), d.z), g = a * 130.;
  for (int i = 0; i < 2; i++) {
    vec2 id = floor(g), f = fract(g) - .5 - (hash2(id) - .5) * .7; float r = hash1(id + 2.7);
    float tw = .6 + .4 * sin(uT * (1. + r * 3.) + r * 90.);
    c += mix(vec3(1., .85, .7), vec3(.7, .85, 1.), hash1(id + 8.)) * smoothstep(.13, .0, length(f)) * step(.93, r) * tw * 1.3 * smoothstep(.0, .16, d.z);
    g = g * .47 + 31.;
  }
  float s1 = curtain(vec2(a.x, a.y - .035), uT), s2 = curtain(vec2(a.x * 1.4 + 3., a.y - .10), uT * .8 + 40.);
  c += (mix(vec3(.05, .95, .50), vec3(.45, .20, .95), smoothstep(.12, .42, a.y)) * s1 * .30 + vec3(.10, .55, .85) * s2 * .20) * (.4 + .6 * noise(vec2(a.x * 2. + uT * .06, 3.)));
  float m = dot(d, normalize(MOON)), disc = smoothstep(.99958, .99964, m);
  vec2 mp = vec2(dot(d, normalize(cross(MOON, vec3(0., 0., 1.)))), d.z) * 90.;
  c = mix(c, vec3(.95, .93, .86) * (.62 + .4 * fbm(mp)), disc);
  c = c * uNight + uFlash * .05 * uNight;
  vec2 p = (uv * 2. - 1. - uShift) * vec2(uAspect, 1.);
  c += (1. - uNight) * vec3(.040, .012, .032) * exp(-dot(p, p) * 1.1);
  o = vec4(c, 1.);
}`;

/* ثلج + غبار الفراشة + ألعاب نارية */
SH.spriteVS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
uniform mat4 uVP; uniform vec3 uPath[200], uEye, uAt, uColA, uColB; uniform float uT, uScale, uAge; uniform int uMode, uKind;
out vec4 vC; out float vSoft;
${GLSL_NOISE}
vec3 path(float t) { float x = clamp(t / .1, 0., 198.9); int i = int(x); return mix(uPath[i], uPath[i + 1], x - float(i)); }
void hide() { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); vSoft = 1.; }
void main() {
  vec3 p; float size; vSoft = 1.;
  if (uMode == 0) {                                    // ثلج: a = مكان، سرعة  b = طور، حجم، وقت
    float age = uT - b.z; if (age < 0.) { hide(); return; }
    p = a.xyz; p.z = mod(p.z - uT * a.w, 10.);
    p.xy += vec2(sin(uT * .6 + b.x), cos(uT * .45 + b.x * 1.7)) * .28; size = b.y;
    float d = distance(p, uEye); vC = vec4(vec3(.72, .80, .96) * .55, 1.) * min(age, 1.) * smoothstep(.6, 2.2, d) * smoothstep(0., .4, p.z);
    vSoft = smoothstep(5., 1.5, d);
  } else if (uMode == 1) {                             // غبار: a = دفعة، وقت  b = عمر، طور، لون، حجم
    float age = uT - a.w; if (age < 0. || age > b.x) { hide(); return; }
    float k = age / b.x; p = path(a.w) + a.xyz * (.04 + .42 * age) - vec3(0., 0., .22 * age * age);
    vec3 c = b.z < .3 ? vec3(1., .45, .70) : b.z < .55 ? vec3(1., .85, .55) : vec3(.45, .72, 1.);
    size = b.w; vC = vec4(c * 2.2 * (1. - k) * (1. - k) * (.55 + .45 * sin(uT * 13. + b.y * 40.)), 0.);
  } else if (uMode == 2) {                             // أثر الفراشة الحر: a = مكان، وقت  b = سرعة، طور
    float age = uT - a.w; if (age < 0. || age > 1.5) { hide(); return; }
    float k = age / 1.5; p = a.xyz + b.xyz * age - vec3(0., 0., .2 * age * age); size = .02;
    vC = vec4(mix(vec3(.4, .7, 1.), vec3(1., .6, .85), b.w) * 2.4 * (1. - k) * (.5 + .5 * sin(uT * 15. + b.w * 50.)), 0.);
  } else {                                             // ألعاب نارية: a = اتجاه، تأخير الذيل  b = عشوائي
    float age = uAge - a.w * .22;
    if (uAge < 0.) {
      float k = 1. + uAge - a.w * .16; if (k < 0. || b.x > .2) { hide(); return; }
      p = mix(vec3(uAt.x * .86, uAt.y, 0.), uAt, 1. - (1. - k) * (1. - k)); size = .06 * (1. - a.w); vC = vec4(vec3(2.6, 1.7, .8) * (1. - a.w), 0.);
    } else {
      if (age < 0. || age > 2.6) { hide(); return; }
      vec3 dir = normalize(a.xyz) * (.82 + .25 * b.x);
      if (uKind == 1) { float t = b.y * 6.2832; dir = vec3(16. * sin(t) * sin(t) * sin(t), 0., 13. * cos(t) - 5. * cos(2. * t) - 2. * cos(3. * t) - cos(4. * t)) / 15. * (.94 + .08 * b.x); }
      if (uKind == 2) dir = vec3(cos(b.y * 6.2832), (b.x - .5) * .15, sin(b.y * 6.2832)) * (b.z > .5 ? 1. : .55);
      float reach = 2.9 * (1. - exp(-age * 2.1)); p = uAt + dir * reach - vec3(0., 0., .30 * age * age);
      float k = age / 2.6, tw = k > .5 ? .4 + .6 * step(.4, fract(sin(floor(uT * 18.) + b.x * 91.) * 43.7)) : 1.;
      size = .062 * (1. - a.w * .75); vC = vec4(mix(uColA, uColB, smoothstep(.15, .7, k + b.z * .2)) * (uKind == 0 ? 2.1 : .95) * pow(1. - k, 1.6) * (1. - a.w * .85) * tw, 0.);
      vC.rgb += vec3(.25) * exp(-age * 9.) * (1. - a.w);
    }
  }
  gl_Position = uVP * vec4(p, 1.); float px = size * uScale / gl_Position.w;
  if (px < 1.6) { vC *= px * px / 2.56; px = 1.6; }
  gl_PointSize = min(px, 90.);
}`;
SH.spriteFS = `
in vec4 vC; in float vSoft; out vec4 o;
void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., mix(.45, .0, vSoft), r) * mix(1., .75, vSoft);
  if (a <= 0.) discard; o = vC * a; }`;

SH.aoFS = `
in vec2 uv; out vec4 o; uniform sampler2D uDepth; uniform mat4 uProj; uniform vec2 uPx; uniform float uRadius;
${GLSL_NOISE}
float z(vec2 p) { float d = textureLod(uDepth, p, 0.).r * 2. - 1.; return uProj[3][2] / (d + uProj[2][2]); }
vec3 pos(vec2 p) { p = clamp(p, uPx, 1. - uPx); float d = z(p); vec2 n = p * 2. - 1.; return vec3((n + uProj[2].xy) * d / vec2(uProj[0][0], uProj[1][1]), d); }
void main() {
  vec3 p = pos(uv); if (p.z > 26.) { o = vec4(1.); return; }
  vec3 dx = pos(uv + vec2(uPx.x, 0.)) - p, dx2 = p - pos(uv - vec2(uPx.x, 0.)), dy = pos(uv + vec2(0., uPx.y)) - p, dy2 = p - pos(uv - vec2(0., uPx.y));
  vec3 n = normalize(cross(abs(dx.z) < abs(dx2.z) ? dx : dx2, abs(dy.z) < abs(dy2.z) ? dy : dy2)); if (n.z > 0.) n = -n;
  float a = ign(gl_FragCoord.xy) * 6.283, sum = 0.; vec2 scale = uRadius * vec2(uProj[0][0], uProj[1][1]) * .5 / p.z;
  for (int i = 0; i < 14; i++) {
    float r = (float(i) + .6) / 14., t = a + float(i) * 2.39996; vec3 d = pos(uv + vec2(cos(t), sin(t)) * r * scale) - p;
    float l = length(d); sum += max(dot(n, d) / (l + .001) - .08, 0.) * smoothstep(uRadius * 1.6, uRadius * .4, l);
  }
  o = vec4(vec3(clamp(1. - sum / 14. * 2.1, 0., 1.)), 1.);
}`;
SH.aoApplyFS = `
in vec2 uv; out vec4 o; uniform sampler2D uAO; uniform vec2 uPx;
void main() { float s = 0.; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) s += texture(uAO, uv + (vec2(x, y) + .5) * uPx).r;
  o = vec4(vec3(s / 16.), 1.); }`;

SH.titleVS = `
uniform vec2 uC, uH; out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = vec2(p.x, 1. - p.y); gl_Position = vec4(uC + (p * 2. - 1.) * uH, 0., 1.); }`;
SH.titleFS = `
in vec2 uv; out vec4 o; uniform sampler2D uTex, uDepth; uniform mat4 uProj; uniform float uReveal, uT, uRtl, uOcc; uniform vec2 uTexPx, uView;
float m(vec2 p, float l) { return textureLod(uTex, p, l).r; }
void main() {
  float x = mix(uv.x, 1. - uv.x, uRtl), show = 1. - smoothstep(uReveal - .035, uReveal, x);
  float d = texture(uDepth, gl_FragCoord.xy / uView).r * 2. - 1.; d = uProj[3][2] / (d + uProj[2][2]);
  if (uOcc > .5 && d < 9.25) show = 0.;
  float a = m(uv, 0.); vec2 e = uTexPx * 3.;
  vec2 g = vec2(m(uv - vec2(e.x, 0.), 1.5) - m(uv + vec2(e.x, 0.), 1.5), m(uv + vec2(0., e.y), 1.5) - m(uv - vec2(0., e.y), 1.5));
  vec3 n = normalize(vec3(g * 1.5, .55)), r = reflect(vec3(0., 0., -1.), n);
  float band = .5 + .5 * sin(r.y * 5.5 + 1.1 + uv.y * 3.);
  vec3 gold = mix(vec3(.62, .24, .035), vec3(1.15, .72, .24), band) + vec3(.9, .8, .6) * pow(max(dot(n, normalize(vec3(-.45, .65, .6))), 0.), 14.);
  float sweep = (uv.x + uv.y * .12 - fract(uT * .14) * 1.8 + .3) * 13.; sweep = exp(-sweep * sweep); gold += vec3(.9, .8, .6) * sweep;
  float tip = (x - uReveal + .02) * 30.; tip = exp(-tip * tip) * step(uReveal, 1.02); gold += vec3(.8, 1.4, 3.) * tip;
  float halo = m(uv, 3.5) * .25 + m(uv, 5.) * .5;
  o = vec4(gold * a + vec3(1., .40, .10) * halo * .16 * (1. - a), max(a, halo * .3)) * show;
}`;

/* توهج النجمة */
SH.flareFS = `
in vec2 uv; out vec4 o; uniform vec2 uAt2; uniform float uAspect, uPower, uT, uSize;
void main() { vec2 p = (uv * 2. - 1. - uAt2) * vec2(uAspect, 1.) / uSize; float r = length(p);
  if (r > 1.) discard; float fade = pow(1. - r, 2.), a = atan(p.y, p.x) + uT * .05;
  float rays = pow(abs(cos(a * 2.)), 60.) * .9 + pow(abs(cos(a * 4. + .4)), 40.) * .35 + pow(abs(cos(a * 7.)), 16.) * .10;
  o = vec4(vec3(1., .68, .30) * (rays * .55 + .16 * exp(-r * 7.)) * fade * uPower, 0.); }`;

SH.downFS = `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
vec3 s(float x, float y) { vec3 c = min(textureLod(uTex, uv + vec2(x, y) * uPx, 0.).rgb, vec3(14.)); return c; }
void main() {
  vec3 c = s(0., 0.) * .125 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125
    + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625 + (s(-2., -2.) + s(2., -2.) + s(-2., 2.) + s(2., 2.)) * .03125;
  if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.85, 2.1, l); }
  o = vec4(c, 1.); }`;
SH.upFS = `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uGain;
void main() { vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
  c += textureLod(uTex, uv + vec2(x, y) * uPx, 0.).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(c / 16. * uGain, 1.); }`;

SH.finalFS = `
in vec2 uv; out vec4 o; uniform sampler2D uTex, uBloom; uniform float uT, uPixel; uniform vec2 uView, uRes;
${GLSL_NOISE}
void main() {
  vec2 c = uv - .5; float r2 = dot(c, c); vec2 off = uPixel > .5 ? vec2(0.) : c * r2 * .006; vec3 col;
  col.r = textureLod(uTex, uv + off, 0.).r; col.g = textureLod(uTex, uv, 0.).g; col.b = textureLod(uTex, uv - off, 0.).b;
  col += textureLod(uBloom, uv, 0.).rgb;
  if (uPixel > .5) { vec2 f = fract(uv * uRes); col *= .86 + .14 * step(.14, min(f.x, f.y)); }
  col *= 1.06 * (1. - r2 * .75);
  col = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * col * 1.55;
  col = (col * (col + .0245786) - .000090537) / (col * (.983729 * col + .4329510) + .238081);
  col = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * col;
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  o = vec4(col + (hash1(gl_FragCoord.xy + fract(uT) * 91.) - .5) * .018, 1.);
}`;
