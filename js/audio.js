"use strict";
/* صندوق موسيقى يعزف Jingle Bells (لحن 1857، ملكية عامة) بدون أي ملف صوتي */

class MusicBox {
  constructor() { this.ctx = null; this.on = true; this.level = 0.55; }

  /* المتصفح ما يسمح بالصوت إلا بعد أول لمسة من الزائر */
  start(clock) {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    this.clock = clock;
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? this.level : 0;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter);
    limiter.connect(ctx.destination);
    this.tap = limiter;

    // صدى قاعة
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * pow(1 - i / len, 3.2); }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    this.reverb.connect(wet).connect(this.master);
    const nb = this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    this.bar = 0; this.song = 0; this.next = ctx.currentTime + 0.12;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  out(node, pan = 0) {
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain();
    if (p.pan) p.pan.value = pan;
    node.connect(p); p.connect(this.master); p.connect(this.reverb);
  }
  bell(midi, at, vel = 1) {
    const f = 440 * 2 ** ((midi - 69) / 12), sum = this.ctx.createGain();
    for (const [ratio, gain, decay] of [[1, 0.20, 1.5], [2.0, 0.055, 0.9], [3.01, 0.045, 0.45], [5.43, 0.02, 0.16]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = f * ratio;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain * vel, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      o.connect(g).connect(sum); o.start(at); o.stop(at + decay + 0.05);
    }
    this.out(sum, clamp((midi - 72) / 30, -0.5, 0.5));
  }
  pad(midi, at, dur, vel = 1) {
    const f = 440 * 2 ** ((midi - 69) / 12), g = this.ctx.createGain(), lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.045 * vel, at + dur * 0.25);
    g.gain.linearRampToValueAtTime(0, at + dur * 1.25);
    for (const cents of [-6, 6]) {
      const o = this.ctx.createOscillator();
      o.type = "triangle"; o.frequency.value = f; o.detune.value = cents; o.connect(lp); o.start(at); o.stop(at + dur * 1.3);
    }
    this.out(lp.connect(g));
  }
  burst(at, freq, type, vel, decay, q = 1) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, at); f.Q.value = q;
    g.gain.setValueAtTime(vel, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    s.connect(f).connect(g); s.start(at, Math.random() * 0.5); s.stop(at + decay + 0.02);
    this.out(g, Math.random() * 0.6 - 0.3);
    return f;
  }

  schedule() {
    while (this.next < this.ctx.currentTime + 0.35) {
      if (this.clock() < TIME.tree - 1.2) { this.introBar(this.next); this.next += 2.0; this.song = 0; }
      else { this.jingleBar(this.next, this.song++ % 32); this.next += 4 * 0.33; }
    }
  }
  introBar(at) {                                      // مقدمة هادية مع الوردة
    const chord = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]][this.bar++ % 4];
    chord.forEach((n) => this.pad(n - 12, at, 2));
    [0, 1, 2, 3, 2, 1, 2, 3].forEach((k, i) => this.bell(chord[k] + (i === 3 ? 24 : 12), at + i * 0.25, 0.5 + 0.2 * (i % 2 === 0)));
  }
  jingleBar(at, bar) {
    const beat = 0.33;
    const [G, C_, D, E, F, Gh, A, B, Ch] = [67, 72, 74, 76, 77, 79, 69, 71, 84];
    const verse = [
      [G, 1, E, 1, D, 1, C_, 1], [G, 3, G, .5, G, .5], [G, 1, E, 1, D, 1, C_, 1], [A, 4], [A, 1, F, 1, E, 1, D, 1], [B, 4], [Gh, 1, Gh, 1, F, 1, D, 1], [E, 4],
      [G, 1, E, 1, D, 1, C_, 1], [G, 4], [G, 1, E, 1, D, 1, C_, 1], [A, 3, A, 1], [A, 1, F, 1, E, 1, D, 1], [Gh, 1, Gh, 1, Gh, 1, Gh, 1], [A + 12, 1, Gh, 1, F, 1, D, 1], [C_, 4]];
    const chorus = [
      [E, 1, E, 1, E, 2], [E, 1, E, 1, E, 2], [E, 1, Gh, 1, C_, 1.5, D, .5], [E, 4], [F, 1, F, 1, F, 1.5, F, .5], [F, 1, E, 1, E, 1, E, .5, E, .5], [E, 1, D, 1, D, 1, E, 1], [D, 2, Gh, 2],
      [E, 1, E, 1, E, 2], [E, 1, E, 1, E, 2], [E, 1, Gh, 1, C_, 1.5, D, .5], [E, 4], [F, 1, F, 1, F, 1.5, F, .5], [F, 1, E, 1, E, 1, E, .5, E, .5], [Gh, 1, Gh, 1, F, 1, D, 1], [Ch, 4]];
    const chords = "CCCCFCGGCCCCFCGC" + "CCCFFGGCCCCFFGGC";
    const line = bar < 16 ? chorus[bar] : verse[bar - 16];
    const chord = { C: [48, 55, 64], F: [41, 57, 60], G: [43, 55, 59] }[chords[bar]];
    let t = at;
    for (let i = 0; i < line.length; i += 2) { this.bell(line[i], t, 1); if (line[i + 1] >= 2) this.bell(line[i] - 12, t + beat, 0.35); t += line[i + 1] * beat; }
    this.pad(chord[0], at, 4 * beat, 1.7);
    [1, 2].forEach((k) => this.pad(chord[k], at, 4 * beat, 0.9));
    for (let i = 0; i < 4; i++) {
      this.bell(chord[i % 2 ? 1 + (i >> 1) : 0] + (i % 2 ? 12 : 12), at + i * beat, 0.28);
      this.burst(at + i * beat, 7800, "bandpass", 0.05, 0.12, 3);
      this.burst(at + (i + 0.5) * beat, 9000, "bandpass", 0.025, 0.07, 3);
    }
  }

  boom() {
    if (!this.ctx || !this.on) return;
    const at = this.ctx.currentTime + 0.12, f = this.burst(at, 900, "lowpass", 0.5, 1.3);
    f.frequency.exponentialRampToValueAtTime(70, at + 0.9);
    for (let i = 0; i < 9; i++) this.burst(at + 0.5 + Math.random() * 1.1, 5200, "highpass", 0.03, 0.05);
  }
  chime() {
    if (!this.ctx || !this.on) return;
    [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => this.bell(n, this.ctx.currentTime + 0.05 + i * 0.09, 0.5));
  }
  toggle() {
    this.on = !this.on;
    if (this.ctx) this.master.gain.setTargetAtTime(this.on ? this.level : 0, this.ctx.currentTime, 0.12);
    return this.on;
  }
  sleep(hidden) { if (this.ctx) hidden ? this.ctx.suspend() : this.ctx.resume(); }
}
