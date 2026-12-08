// Procedural Web Audio engine: instruments, SFX and a lookahead sequencer.
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.events = [];
    this.evIdx = 0;
    this.startCtx = 0;
    this.playing = false;
    this.offset = 0; // user calibration (s)
    this.volume = 0.8;
  }

  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp).connect(ctx.destination);

    this.music = ctx.createGain();
    this.music.gain.value = 0.85;
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 1.0;
    this.sfx.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(3.2, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    this.reverb.connect(this.wet).connect(this.master);

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    setInterval(() => this._schedule(), 25);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  _impulse(sec, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  get latency() {
    const c = this.ctx;
    if (!c) return 0;
    return (c.outputLatency || 0) + (c.baseLatency || 0) * 0.5;
  }

  songTime() {
    if (!this.ctx) return 0;
    return this.ctx.currentTime - this.startCtx;
  }
  // what the player currently hears/sees
  visualTime() {
    return this.songTime() - this.latency - this.offset;
  }
  when(t) {
    return this.startCtx + t;
  }
  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  async resume() {
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
  }

  startSong(events, lead = 0.4) {
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setValueAtTime(0.85, this.ctx.currentTime);
    this.events = events.slice().sort((a, b) => a.t - b.t);
    this.evIdx = 0;
    this.startCtx = this.ctx.currentTime + lead;
    this.playing = true;
    this._schedule();
  }

  stopSong() {
    this.playing = false;
    this.events = [];
    if (this.music) {
      const g = this.music.gain;
      const now = this.ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + 0.15);
      g.linearRampToValueAtTime(0.85, now + 0.9);
    }
  }

  _schedule() {
    if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
    const horizon = this.songTime() + 0.3;
    while (this.evIdx < this.events.length && this.events[this.evIdx].t < horizon) {
      const e = this.events[this.evIdx++];
      const w = Math.max(this.ctx.currentTime, this.when(e.t));
      try {
        this[e.i](w, ...(e.a || []));
      } catch (err) {
        console.warn(err);
      }
    }
  }

  // ---------- building blocks ----------
  _osc(type, f, when) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, when);
    return o;
  }
  _gain(v = 0) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }
  _env(g, when, a, peak, d, sustain = 0.0001) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), when + a + d);
  }
  _noise(when, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.start(when, Math.random() * 1.5);
    s.stop(when + dur + 0.05);
    return s;
  }
  _filter(type, f, q = 1) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }
  _out(node, bus, wet = 0) {
    node.connect(bus);
    if (wet > 0) {
      const s = this._gain(wet);
      node.connect(s).connect(this.reverb);
    }
  }

  // ---------- music instruments ----------
  kick(w, v = 1) {
    const o = this._osc('sine', 140, w);
    o.frequency.exponentialRampToValueAtTime(40, w + 0.14);
    const g = this._gain();
    this._env(g, w, 0.002, 0.9 * v, 0.42);
    o.connect(g);
    this._out(g, this.music);
    o.start(w);
    o.stop(w + 0.5);
  }

  taiko(w, v = 1, p = 1) {
    const o = this._osc('sine', 105 * p, w);
    o.frequency.exponentialRampToValueAtTime(58 * p, w + 0.28);
    const g = this._gain();
    this._env(g, w, 0.003, 0.85 * v, 0.9);
    o.connect(g);
    this._out(g, this.music, 0.25);
    o.start(w);
    o.stop(w + 1.0);
    const n = this._noise(w, 0.3);
    const f = this._filter('bandpass', 220 * p, 1.2);
    const ng = this._gain();
    this._env(ng, w, 0.002, 0.5 * v, 0.22);
    n.connect(f).connect(ng);
    this._out(ng, this.music, 0.2);
  }

  rim(w, v = 0.5) {
    const o = this._osc('triangle', 820, w);
    const g = this._gain();
    this._env(g, w, 0.001, 0.35 * v, 0.06);
    o.connect(g);
    this._out(g, this.music, 0.15);
    o.start(w);
    o.stop(w + 0.1);
    const n = this._noise(w, 0.06);
    const f = this._filter('bandpass', 2800, 2);
    const ng = this._gain();
    this._env(ng, w, 0.001, 0.4 * v, 0.05);
    n.connect(f).connect(ng);
    this._out(ng, this.music);
  }

  wood(w, v = 0.6, hi = false) {
    const o = this._osc('sine', hi ? 1500 : 1050, w);
    const g = this._gain();
    this._env(g, w, 0.001, 0.5 * v, 0.07);
    o.connect(g);
    this._out(g, this.music, 0.3);
    o.start(w);
    o.stop(w + 0.12);
  }

  shaker(w, v = 0.25) {
    const n = this._noise(w, 0.08);
    const f = this._filter('highpass', 6500, 0.7);
    const g = this._gain();
    this._env(g, w, 0.006, 0.28 * v, 0.06);
    n.connect(f).connect(g);
    this._out(g, this.music);
  }

  bass(w, m, dur = 0.5, v = 0.6) {
    const f0 = mtof(m);
    const o = this._osc('sawtooth', f0, w);
    const o2 = this._osc('sine', f0 / 2, w);
    const lp = this._filter('lowpass', 900, 3);
    lp.frequency.setValueAtTime(1100, w);
    lp.frequency.exponentialRampToValueAtTime(180, w + Math.min(dur, 0.4));
    const g = this._gain();
    g.gain.setValueAtTime(0.0001, w);
    g.gain.linearRampToValueAtTime(0.32 * v, w + 0.01);
    g.gain.setValueAtTime(0.28 * v, w + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, w + dur + 0.08);
    const g2 = this._gain(0.6 * v);
    o.connect(lp).connect(g);
    o2.connect(g2).connect(g);
    this._out(g, this.music);
    o.start(w); o2.start(w);
    o.stop(w + dur + 0.1); o2.stop(w + dur + 0.1);
  }

  pad(w, midis, dur = 2.4, v = 0.35, bright = 1) {
    const g = this._gain();
    const lp = this._filter('lowpass', 700 * bright, 0.7);
    g.gain.setValueAtTime(0.0001, w);
    g.gain.linearRampToValueAtTime(0.11 * v, w + Math.min(0.6, dur * 0.3));
    g.gain.setValueAtTime(0.11 * v, w + dur * 0.85);
    g.gain.linearRampToValueAtTime(0.0001, w + dur + 0.9);
    lp.connect(g);
    this._out(g, this.music, 0.6);
    for (const m of midis) {
      for (const det of [-8, 7]) {
        const o = this._osc('sawtooth', mtof(m), w);
        o.detune.value = det;
        o.connect(lp);
        o.start(w);
        o.stop(w + dur + 1);
      }
    }
  }

  pluck(w, m, v = 0.5) {
    const f0 = mtof(m);
    const o = this._osc('triangle', f0 * 1.02, w);
    o.frequency.exponentialRampToValueAtTime(f0, w + 0.03);
    const o2 = this._osc('sine', f0 * 2, w);
    const lp = this._filter('lowpass', 4500, 1);
    lp.frequency.exponentialRampToValueAtTime(900, w + 0.6);
    const g = this._gain();
    this._env(g, w, 0.002, 0.3 * v, 1.3);
    const g2 = this._gain(0.25);
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g);
    this._out(g, this.music, 0.35);
    o.start(w); o2.start(w);
    o.stop(w + 1.4); o2.stop(w + 1.4);
  }

  bell(w, m, v = 0.6, bus = 'sfx') {
    const f0 = mtof(m);
    const parts = [[1, 1, 2.6], [2.0, 0.45, 1.8], [3.01, 0.28, 1.2], [4.17, 0.18, 0.8], [5.43, 0.1, 0.5]];
    const out = this._gain(1);
    this._out(out, bus === 'sfx' ? this.sfx : this.music, 0.55);
    for (const [r, a, d] of parts) {
      const o = this._osc('sine', f0 * r, w);
      const g = this._gain();
      this._env(g, w, 0.002, 0.22 * a * v, d);
      o.connect(g).connect(out);
      o.start(w);
      o.stop(w + d + 0.1);
    }
  }

  gong(w, v = 0.8, base = 98) {
    const parts = [[1, 1, 5], [1.48, 0.5, 4], [2.09, 0.4, 3.2], [2.71, 0.25, 2.5], [3.6, 0.15, 1.6]];
    const out = this._gain(1);
    this._out(out, this.music, 0.6);
    for (const [r, a, d] of parts) {
      const o = this._osc('sine', base * r, w);
      o.frequency.exponentialRampToValueAtTime(base * r * 0.985, w + d);
      const g = this._gain();
      g.gain.setValueAtTime(0.0001, w);
      g.gain.linearRampToValueAtTime(0.25 * a * v, w + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, w + d);
      o.connect(g).connect(out);
      o.start(w);
      o.stop(w + d + 0.1);
    }
    this.taiko(w, v * 0.8, 0.7);
  }

  riser(w, dur = 1.2, v = 0.5) {
    const n = this._noise(w, dur);
    const f = this._filter('bandpass', 300, 2);
    f.frequency.setValueAtTime(300, w);
    f.frequency.exponentialRampToValueAtTime(6000, w + dur);
    const g = this._gain();
    g.gain.setValueAtTime(0.0001, w);
    g.gain.exponentialRampToValueAtTime(0.35 * v, w + dur * 0.95);
    g.gain.linearRampToValueAtTime(0.0001, w + dur + 0.02);
    n.connect(f).connect(g);
    this._out(g, this.music, 0.3);
  }

  // ---------- SFX (player-driven) ----------
  anvil(w, v = 1, pitch = 1, bright = 1) {
    const base = 880 * pitch;
    const parts = [[1, 1, 1.1], [2.76, 0.55 * bright, 0.55], [5.4, 0.35 * bright, 0.28], [8.93, 0.2 * bright, 0.14]];
    const out = this._gain(1);
    this._out(out, this.sfx, 0.35);
    for (const [r, a, d] of parts) {
      const o = this._osc('sine', base * r, w);
      const g = this._gain();
      this._env(g, w, 0.001, 0.2 * a * v, d);
      o.connect(g).connect(out);
      o.start(w);
      o.stop(w + d + 0.05);
    }
    const n = this._noise(w, 0.05);
    const f = this._filter('bandpass', 4200, 1.5);
    const ng = this._gain();
    this._env(ng, w, 0.001, 0.5 * v, 0.04);
    n.connect(f).connect(ng).connect(out);
    const t = this._osc('sine', 160, w);
    t.frequency.exponentialRampToValueAtTime(55, w + 0.1);
    const tg = this._gain();
    this._env(tg, w, 0.001, 0.6 * v, 0.14);
    t.connect(tg).connect(out);
    t.start(w);
    t.stop(w + 0.2);
  }

  heavy(w, v = 1) {
    this.anvil(w, v * 1.1, 0.62, 1.2);
    this.taiko(w, v, 0.75);
    const n = this._noise(w, 0.9);
    const f = this._filter('lowpass', 2500, 0.5);
    f.frequency.exponentialRampToValueAtTime(200, w + 0.8);
    const g = this._gain();
    this._env(g, w, 0.002, 0.45 * v, 0.8);
    n.connect(f).connect(g);
    this._out(g, this.sfx, 0.4);
  }

  thud(w, v = 0.6) {
    const o = this._osc('sine', 95, w);
    o.frequency.exponentialRampToValueAtTime(50, w + 0.12);
    const g = this._gain();
    this._env(g, w, 0.002, 0.5 * v, 0.16);
    o.connect(g);
    this._out(g, this.sfx);
    o.start(w);
    o.stop(w + 0.2);
    const n = this._noise(w, 0.1);
    const f = this._filter('lowpass', 500);
    const ng = this._gain();
    this._env(ng, w, 0.002, 0.3 * v, 0.08);
    n.connect(f).connect(ng);
    this._out(ng, this.sfx);
  }

  whoosh(w, dur = 0.35, f1 = 300, f2 = 1400, v = 0.5) {
    const n = this._noise(w, dur);
    const f = this._filter('bandpass', f1, 1.2);
    f.frequency.setValueAtTime(f1, w);
    f.frequency.exponentialRampToValueAtTime(f2, w + dur);
    const g = this._gain();
    g.gain.setValueAtTime(0.0001, w);
    g.gain.linearRampToValueAtTime(0.5 * v, w + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, w + dur);
    n.connect(f).connect(g);
    this._out(g, this.sfx, 0.2);
  }

  fire(w, v = 0.7) {
    this.whoosh(w, 0.45, 200, 900, v);
    const n = this._noise(w, 0.6);
    const f = this._filter('lowpass', 300, 0.5);
    const g = this._gain();
    this._env(g, w, 0.04, 0.5 * v, 0.5);
    n.connect(f).connect(g);
    this._out(g, this.sfx);
  }

  shing(w, v = 0.6, dir = 1) {
    const out = this._gain(1);
    this._out(out, this.sfx, 0.4);
    for (const [f, a] of [[2100, 1], [3350, 0.6], [5200, 0.3]]) {
      const o = this._osc('sine', dir > 0 ? f * 0.85 : f * 1.15, w);
      o.frequency.exponentialRampToValueAtTime(f, w + 0.08);
      const g = this._gain();
      this._env(g, w, 0.004, 0.1 * a * v, 0.45);
      o.connect(g).connect(out);
      o.start(w);
      o.stop(w + 0.5);
    }
    this.whoosh(w, 0.18, 1500, 6000, v * 0.6);
  }

  grind(w, v = 0.6, good = true) {
    const n = this._noise(w, 0.24);
    const f = this._filter('bandpass', good ? 2600 : 900, good ? 1.6 : 0.8);
    f.frequency.setValueAtTime(good ? 2200 : 800, w);
    f.frequency.linearRampToValueAtTime(good ? 4200 : 1100, w + 0.2);
    const g = this._gain();
    g.gain.setValueAtTime(0.0001, w);
    g.gain.linearRampToValueAtTime(0.55 * v, w + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, w + 0.22);
    n.connect(f).connect(g);
    this._out(g, this.sfx, 0.15);
    if (good) {
      const o = this._osc('sine', 3900, w);
      const og = this._gain();
      this._env(og, w, 0.002, 0.05 * v, 0.35);
      o.connect(og);
      this._out(og, this.sfx, 0.3);
      o.start(w);
      o.stop(w + 0.4);
    }
  }

  chisel(w, v = 0.6) {
    const n = this._noise(w, 0.04);
    const f = this._filter('bandpass', 6500, 2);
    const g = this._gain();
    this._env(g, w, 0.001, 0.35 * v, 0.03);
    n.connect(f).connect(g);
    this._out(g, this.sfx);
  }

  steamStart(w, v = 0.7) {
    const n = this._noise(w, 8);
    const hp = this._filter('highpass', 1800, 0.5);
    const bp = this._filter('peaking', 5000, 0.8);
    bp.gain.value = 6;
    const g = this._gain();
    g.gain.setValueAtTime(0.0001, w);
    g.gain.linearRampToValueAtTime(0.6 * v, w + 0.04);
    g.gain.exponentialRampToValueAtTime(0.22 * v, w + 0.6);
    n.connect(hp).connect(bp).connect(g);
    this._out(g, this.sfx, 0.3);
    const n2 = this._noise(w, 0.5);
    const lp = this._filter('lowpass', 900, 0.6);
    const g2 = this._gain();
    this._env(g2, w, 0.01, 0.6 * v, 0.45);
    n2.connect(lp).connect(g2);
    this._out(g2, this.sfx);
    return {
      stop: (t) => {
        const tt = Math.max(t, this.ctx.currentTime);
        g.gain.cancelScheduledValues(tt);
        g.gain.setValueAtTime(0.15 * v, tt);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.5);
        try { n.stop(tt + 0.6); } catch (e) { /* already stopped */ }
      },
    };
  }

  seal(w) {
    this.taiko(w, 0.9, 0.9);
    this.wood(w + 0.01, 0.7);
  }

  reveal(w) {
    this.gong(w, 1, 73.4);
    [62, 69, 74, 77, 81].forEach((m, i) => this.bell(w + 0.12 * i + 0.3, m, 0.5, 'music'));
    this.pad(w, [50, 57, 62, 65, 69], 6, 0.6, 1.4);
  }

  ui(w) {
    this.wood(w, 0.35, true);
  }
}
