// 剑鸣 · BLADESONG — game orchestration: timing, judgement, techniques, staging.
import * as THREE from 'three';
import './style.css';
import { World, POS, SHOTS } from './scene.js';
import { Blade } from './blade.js';
import { Sparks, Floaters, Puffs, Shockwaves } from './effects.js';
import { Cues } from './cues.js';
import { AudioEngine } from './audio.js';
import { buildChart, DIFFICULTIES, BEAT, BAR, IS_HOLD, IS_DIR, RUNE_U, SONG_END } from './chart.js';
import { buildMusic } from './music.js';
import { UI } from './ui.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const VALUE = { perfect: 1, good: 0.6, miss: 0 };
const RANK = { miss: 0, good: 1, perfect: 2 };
const worse = (a, b) => (RANK[a] <= RANK[b] ? a : b);

const GRADES = [
  { name: '凡铁', pool: ['顽铁', '钝锋', '残刃', '锈心'], flavor: '火候未至，铁性未驯。' },
  { name: '精钢', pool: ['青锋', '秋水', '寒蝉', '断霜'], flavor: '青锋初成，可斩荆棘。' },
  { name: '名剑', pool: ['龙泉', '湛卢', '承影', '含光'], flavor: '寒光照影，龙吟于匣。' },
  { name: '神兵', pool: ['太阿', '干将', '莫邪', '轩辕'], flavor: '一剑既出，星河失色。' },
];

const MAIN_KEYS = new Set(['Space', 'KeyJ', 'KeyK', 'KeyF', 'Enter', 'NumpadEnter', 'KeyS', 'ArrowDown', 'ArrowUp', 'KeyW']);
const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const Q_FURNACE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
const Q_UPRIGHT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
const Q_EDGE = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
const Q_ID = new THREE.Quaternion();
const Y_AXIS = V(0, 1, 0);

class Game {
  constructor() {
    this.world = new World(document.getElementById('app'));
    const scene = this.world.scene;
    this.blade = new Blade(scene);
    this.sparks = new Sparks(scene);
    this.embers = new Floaters(scene, { count: 170, box: new THREE.Box3(V(-3.3, 0.4, -2.7), V(0.8, 3.6, 0.8)), color: 0xff7a2a, size: 0.017, rise: 0.22 });
    this.dust = new Floaters(scene, { count: 240, box: new THREE.Box3(V(-1.0, 0.0, -3.3), V(1.5, 2.6, -0.4)), color: 0x9fbfff, size: 0.008, rise: 0.015, flicker: 0.3 });
    const P = POS.pedestal;
    this.aura = new Floaters(scene, { count: 110, box: new THREE.Box3(V(P.x - 0.3, 0.9, P.z - 0.3), V(P.x + 0.3, 2.8, P.z + 0.3)), color: 0xffc860, size: 0.014, rise: 0.22 });
    this.aura.points.visible = false;
    this.puffs = new Puffs(scene);
    this.shocks = new Shockwaves(scene);
    this.cues = new Cues(scene);
    this.audio = new AudioEngine();

    this.ui = new UI({
      start: (d) => this.start(d),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.restart(),
      quit: () => this.quit(),
      settings: (vol, ofs) => { this.audio.setVolume(vol); this.audio.offset = ofs; },
      click: () => { if (this.audio.ctx) this.audio.ui(this.audio.now()); },
    });

    this.state = 'menu';
    this.sources = new Set();
    this.swipe = null;
    this.strikeT = 9;
    this.chargeK = 0;
    this.bellowsT = 9;
    this.dip = 0;
    this.spin = 0;
    this.steamAcc = 0;
    this.station = 'anvil';
    this.trans = null;
    this.slideU = 0.5;
    this.diffId = this.ui.diff;
    this.auto = new URLSearchParams(location.search).has('auto');

    this._input();
    this.menuIdle(true);
    this.timer = new THREE.Timer();
    this.frames = 0;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------------ staging
  poseFor(name) {
    const b = this.blade, L = b.L, w = this.world;
    const pose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), offset: -L / 2 };
    switch (name) {
      case 'furnace':
        pose.pos.set(POS.furnace.x, 0.72, -1.55);
        pose.quat.copy(Q_FURNACE);
        pose.offset = 0;
        break;
      case 'anvil':
        pose.pos.set(0, w.anvilTop + b.ht(0.5) + 0.002, 0);
        pose.quat.copy(Q_ID);
        pose.offset = -this.slideU * L;
        break;
      case 'trough':
        pose.pos.set(POS.trough.x, lerp(1.02, w.waterY - 0.05, this.dip), POS.trough.z);
        pose.quat.copy(Q_EDGE);
        break;
      case 'bench':
        pose.pos.set(POS.bench.x, w.benchTop + b.ht(0.5) + 0.004, POS.bench.z);
        pose.quat.copy(Q_ID);
        break;
      case 'pedestal':
        pose.pos.set(POS.pedestal.x, 0.98 + L + Math.sin(w.time * 1.2) * 0.015, POS.pedestal.z);
        pose.quat.setFromAxisAngle(Y_AXIS, this.spin).multiply(Q_UPRIGHT);
        pose.offset = 0;
        break;
    }
    return pose;
  }

  setStation(name, dur = 1.4, instant = false) {
    if (name === this.station && !instant) return;
    const r = this.blade.root;
    this.trans = instant ? null : { pos: r.position.clone(), quat: r.quaternion.clone(), offset: this.blade.body.position.x, t0: this.world.time, dur };
    this.station = name;
    if (instant) this.applyPose();
  }

  applyPose() {
    const tgt = this.poseFor(this.station);
    const r = this.blade.root;
    if (this.trans) {
      const f = clamp01((this.world.time - this.trans.t0) / this.trans.dur);
      const e = easeIO(f);
      r.position.lerpVectors(this.trans.pos, tgt.pos, e);
      r.position.y += Math.sin(Math.PI * e) * 0.35;
      r.quaternion.slerpQuaternions(this.trans.quat, tgt.quat, e);
      this.blade.body.position.x = lerp(this.trans.offset, tgt.offset, e);
      if (f >= 1) this.trans = null;
    } else {
      r.position.copy(tgt.pos);
      r.quaternion.copy(tgt.quat);
      this.blade.body.position.x = tgt.offset;
    }
    r.updateMatrixWorld(true);
  }

  updateHammer(dt) {
    const w = this.world;
    const rig = w.hammerRig, h = w.hammer;
    const show = this.station === 'anvil' && !this.trans && (this.state === 'playing' || this.state === 'menu' || this.state === 'paused');
    rig.visible = show;
    if (!show) return;
    rig.rotation.y = 2.0;
    this.strikeT += dt;
    const c = this.chargeK;
    const contactY = w.anvilTop + this.blade.ht(0.5) * 2 + 0.004;
    const s = this.strikeT;
    let k = 0;
    if (s < 0.045) k = Math.pow(s / 0.045, 2);
    else if (s < 0.09) k = 1;
    else if (s < 0.38) k = 1 - easeIO((s - 0.09) / 0.29);
    rig.position.set(lerp(0.2 - 0.05 * c, 0, k), lerp(w.anvilTop + 0.4 + 0.22 * c, contactY, k), lerp(-0.12, 0, k));
    h.position.set(0, 0, 0);
    h.rotation.x = lerp(-0.5 - 0.7 * c, 0, k);
    w.hammerHeadMat.emissiveIntensity = c * 1.6;
  }

  hammerStrike() {
    this.strikeT = 0;
  }

  // ------------------------------------------------------------------ menu
  menuIdle(first = false) {
    this.state = 'menu';
    this.blade.reset(0.62);
    this.blade.mat.envMapIntensity = 1.3;
    this.blade.heat = 0.72;
    this.slideU = 0.5;
    this.setStation('anvil', 0, true);
    this.world.setShot('menu', first ? 50 : 1.2);
    this.world.revealSpot.intensity = 0;
    this.world.key.intensity = 22;
    this.aura.points.visible = false;
    this.cues.clear();
    this.world.whetstone.visible = false;
    this.menuBeat = 0;
    this.chargeK = 0;
    if (!first) this.ui.show('menu');
  }

  updateMenu(dt) {
    const w = this.world;
    const t = w.time;
    const base = SHOTS.menu;
    const a = Math.sin(t * 0.09) * 0.35;
    const dx = base.pos[0] - base.look[0], dz = base.pos[2] - base.look[2];
    w.target.pos.set(base.look[0] + dx * Math.cos(a) - dz * Math.sin(a), base.pos[1] + Math.sin(t * 0.13) * 0.08, base.look[2] + dx * Math.sin(a) + dz * Math.cos(a));
    this.menuBeat += dt;
    if (this.menuBeat > 1.6) {
      this.menuBeat = 0;
      this.slideU = 0.3 + Math.random() * 0.4;
      setTimeout(() => {
        if (this.state !== 'menu') return;
        this.hammerStrike();
        setTimeout(() => {
          if (this.state !== 'menu') return;
          const pt = this.blade.surfacePoint(this.slideU);
          this.sparks.emit(pt, 45, { speed: 2.6, up: 1.3 });
          this.shocks.emit(pt, { size: 0.25 });
          this.blade.spotU = this.slideU;
          this.blade.spot = 0.5;
          if (this.audio.ctx) this.audio.anvil(this.audio.now(), 0.25, 1, 0.8);
        }, 45);
      }, 650);
    }
    this.blade.heat = 0.66 + Math.sin(t * 1.3) * 0.06;
  }

  // ------------------------------------------------------------------ game flow
  async start(diff) {
    this.diffId = diff;
    this.audio.init();
    await this.audio.resume();
    this.W = DIFFICULTIES[diff];
    const chart = buildChart(diff);
    this.notes = chart.notes;
    this.sections = chart.sections;
    this.N = this.notes.length;
    this.posNotes = this.notes.filter((n) => n.type === 'hammer' || n.type === 'charge');
    this.grindNotes = this.notes.filter((n) => n.type === 'grind');
    this.grindNotes.forEach((n, k) => {
      n.toU = n.dir > 0 ? 0.9 : 0.1;
      n.fromU = k ? this.grindNotes[k - 1].toU : 0.1;
    });
    this.quenchNotes = this.notes.filter((n) => n.type === 'quench');
    this.forgeTotal = this.posNotes.length;
    this.forgeDone = 0;
    this.grindDone = 0;
    this.grindSum = 0;
    this.stats = { perfect: 0, good: 0, miss: 0, combo: 0, maxCombo: 0, sum: 0, judged: 0, cat: { tough: [0, 0], hard: [0, 0], sharp: [0, 0], spirit: [0, 0] } };
    this.first = 0;
    this.holding = null;
    this.engraveLast = {};
    this.quenchDone = false;
    this.quenchHeat = 0.95;
    this.lastTitleSec = null;
    this.hintUntil = 0;
    this.chargeK = 0;
    this.dip = 0;
    this.spin = 0;
    this.sources.clear();
    this.swipe = null;

    this.blade.reset(0);
    this.blade.mat.envMapIntensity = 1.3;
    this.blade.heat = 0.45;
    this.setStation('furnace', 0, true);
    this.world.setShot('furnace', 2.5);
    this.world.revealSpot.intensity = 0;
    this.world.key.intensity = 22;
    this.aura.points.visible = false;
    this.cues.clear();
    this.ui.setScore(0, 1);
    this.ui.setCombo(0);
    this.ui.setProgress(0);
    this.ui.setSection('');
    this.ui.hint('');
    this.ui.show('hud');
    this.audio.startSong(buildMusic());
    this.state = 'playing';
  }

  stopAll() {
    if (this.steam) { this.steam.stop(this.audio.now()); this.steam = null; }
    if (this.audio.ctx) {
      this.audio.stopSong();
      if (this.audio.ctx.state !== 'running') this.audio.ctx.resume();
    }
    this.holding = null;
    this.cues.clear();
    this.ui.hint('');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.audio.ctx.suspend();
    this.state = 'paused';
    this.ui.show('pause');
  }

  async resume() {
    if (this.state !== 'paused') return;
    await this.audio.ctx.resume();
    this.state = 'playing';
    this.ui.show('hud');
    this.sources.clear();
    if (this.holding) this.mainUp();
  }

  restart() {
    this.stopAll();
    this.start(this.diffId);
  }

  quit() {
    this.stopAll();
    this.menuIdle();
  }

  sectionAt(t) {
    const s = this.sections;
    for (let i = s.length - 1; i >= 0; i--) if (t >= s[i].start) return s[i];
    return s[0];
  }

  score() {
    const s = this.stats;
    return Math.round((900000 * s.sum) / this.N + (100000 * s.maxCombo) / this.N);
  }

  // ------------------------------------------------------------------ input
  _input() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
        return;
      }
      if (this.state === 'menu' && (e.code === 'Enter') && !e.repeat && document.activeElement === document.body) {
        this.start(this.ui.diff);
        return;
      }
      if (this.state !== 'playing') return;
      if (MAIN_KEYS.has(e.code)) {
        e.preventDefault();
        if (!e.repeat) this.srcDown('k' + e.code);
      } else if (LEFT_KEYS.has(e.code) || RIGHT_KEYS.has(e.code)) {
        e.preventDefault();
        if (!e.repeat) this.dirInput(LEFT_KEYS.has(e.code) ? -1 : 1);
      }
    });
    window.addEventListener('keyup', (e) => {
      if (MAIN_KEYS.has(e.code)) this.srcUp('k' + e.code);
    });
    const el = this.world.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      e.preventDefault();
      if (this.expectsDir()) this.swipe = { x: e.clientX, y: e.clientY, id: e.pointerId, fired: false };
      else this.srcDown('p' + e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      const s = this.swipe;
      if (!s || s.id !== e.pointerId || s.fired) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy)) {
        s.fired = true;
        this.dirInput(Math.sign(dx));
      }
    });
    const up = (e) => {
      const s = this.swipe;
      if (s && s.id === e.pointerId) {
        if (!s.fired) {
          this.srcDown('p' + e.pointerId);
          this.srcUp('p' + e.pointerId);
        }
        this.swipe = null;
      } else this.srcUp('p' + e.pointerId);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
  }

  srcDown(id) {
    const was = this.sources.size > 0;
    this.sources.add(id);
    if (!was) this.mainDown();
  }
  srcUp(id) {
    if (!this.sources.delete(id)) return;
    if (this.sources.size === 0 && this.state === 'playing') this.mainUp();
  }

  expectsDir() {
    const t = this.audio.visualTime();
    const sec = this.sectionAt(t);
    if (sec.id === 'grind') return true;
    for (let i = this.first; i < this.N; i++) {
      const n = this.notes[i];
      if (n.state !== 'pending') continue;
      if (n.t - t > 0.6) break;
      if (n.t - t > -this.W.miss) return !!IS_DIR[n.type];
    }
    return false;
  }

  grade(d) {
    const a = Math.abs(d);
    if (a <= this.W.perfect) return 'perfect';
    if (a <= this.W.good) return 'good';
    return 'miss';
  }

  findNote(t, pred) {
    for (let i = this.first; i < this.N; i++) {
      const n = this.notes[i];
      if (n.t - t > this.W.miss) break;
      if (n.state !== 'pending' || !pred(n)) continue;
      if (Math.abs(n.t - t) <= this.W.miss) return n;
    }
    return null;
  }

  mainDown() {
    if (this.state !== 'playing') return;
    const t = this.audio.visualTime();
    const now = this.audio.now();
    const n = this.findNote(t, (x) => !IS_DIR[x.type]);
    const sec = this.sectionAt(t).id;
    if (n) {
      const d = t - n.t;
      const res = this.grade(d);
      if (IS_HOLD[n.type]) {
        if (res === 'miss') {
          this.resolve(n, 'miss', d, { input: true });
          return;
        }
        n.state = 'holding';
        n.pressRes = res;
        this.holding = n;
        if (n.type === 'charge') this.audio.whoosh(now, (n.tEnd - n.t) * 0.9, 180, 1600, 0.45);
        if (n.type === 'quench') {
          this.steam = this.audio.steamStart(now, 0.75);
          const c = V(POS.trough.x, this.world.waterY, POS.trough.z);
          for (let k = 0; k < 6; k++) this.puffs.emit(c.clone().add(V((Math.random() - 0.5) * 1.2, 0, 0)), { count: 1, size: 0.35, op: 0.45, life: 2.2, speed: 0.7, spread: 0.3 });
          this.world.troughLight.intensity = 6;
        }
      } else this.resolve(n, res, d, { input: true });
    } else if (sec === 'forge1' || sec === 'forge2') {
      this.hammerStrike();
      this.audio.anvil(now, 0.3, 1.15, 0.4);
      this.sparks.emit(this.blade.surfacePoint(this.slideU), 5, { speed: 1.5, heat: 0.7 });
    } else if (sec === 'bellows' || sec === 'countin') {
      this.bellowsT = 0;
      this.audio.fire(now, 0.2);
    }
  }

  mainUp() {
    const n = this.holding;
    if (!n) return;
    const t = this.audio.visualTime();
    const d = t - n.tEnd;
    const rel = d < -this.W.good ? 'miss' : this.grade(d);
    this.finishHold(n, rel, d);
  }

  finishHold(n, rel, d) {
    this.holding = null;
    if (this.steam) { this.steam.stop(this.audio.now()); this.steam = null; }
    this.resolve(n, worse(n.pressRes, rel), d, { input: true });
  }

  dirInput(dir) {
    if (this.state !== 'playing') return;
    const t = this.audio.visualTime();
    const n = this.findNote(t, (x) => IS_DIR[x.type]);
    if (n) {
      const d = t - n.t;
      const res = n.dir === dir ? this.grade(d) : 'miss';
      this.resolve(n, res, d, { input: true, wrongDir: n.dir !== dir });
    } else if (this.sectionAt(t).id === 'grind') {
      this.audio.grind(this.audio.now(), 0.25, false);
    }
  }

  // demo / verification mode (?auto=1): plays the chart itself
  autoplay(t) {
    if (this.holding && t >= this.holding.tEnd) this.srcUp('auto');
    for (let i = this.first; i < this.N; i++) {
      const n = this.notes[i];
      if (n.t > t) break;
      if (n.state !== 'pending') continue;
      if (IS_DIR[n.type]) this.dirInput(n.dir);
      else this.srcDown('auto');
      if (!IS_HOLD[n.type]) this.srcUp('auto');
    }
  }

  // ------------------------------------------------------------------ judgement
  resolve(n, res, d, opts = {}) {
    const t = this.audio.visualTime();
    n.state = 'done';
    n.result = res;
    n.doneAt = t;
    const s = this.stats;
    const v = VALUE[res];
    s[res]++;
    s.sum += v;
    s.judged++;
    s.cat[n.cat][0] += v;
    s.cat[n.cat][1]++;
    if (res === 'miss') s.combo = 0;
    else s.combo++;
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    this.ui.setCombo(s.combo);
    this.ui.setScore(this.score(), s.sum / s.judged);
    const p = this.cuePos(n, _v.clone());
    const sp = this.toScreen(p);
    const sub = res === 'good' && d !== null && d !== undefined ? (d < 0 ? '早' : '迟') : opts.wrongDir ? '反' : '';
    this.ui.judge(res, sp.x, sp.y - 46, sub);
    this.effect(n, res, v, opts, p);
  }

  effect(n, res, v, opts, pt) {
    const now = this.audio.now();
    const hit = res !== 'miss';
    const perfect = res === 'perfect';
    const w = this.world;
    switch (n.type) {
      case 'bellows': {
        const m = w.furnaceMouth;
        if (hit) {
          this.bellowsT = 0;
          w.fireMat.uniforms.uBoost.value = Math.min(1.6, w.fireMat.uniforms.uBoost.value + 0.5 + 0.5 * v);
          this.audio.fire(now, 0.45 + 0.3 * v);
          this.sparks.emit(m, 14 + 22 * v, { speed: 1.5, up: 1.8, spread: 0.6, heat: 0.95, life: 1.1 });
          this.blade.heat = Math.min(1, this.blade.heat + 0.045 * v + 0.01);
        } else {
          this.puffs.emit(m, { count: 2, color: 0x2a2420, size: 0.25, op: 0.5, life: 1.6 });
          if (opts.input) this.audio.thud(now, 0.3);
        }
        break;
      }
      case 'hammer':
      case 'charge': {
        this.forgeDone++;
        const prog = this.forgeDone / this.forgeTotal;
        const heavy = n.type === 'charge';
        const hp = this.blade.surfacePoint(n.pos);
        if (hit) {
          this.hammerStrike();
          if (heavy) {
            this.audio.heavy(now, 1);
            this.sparks.emit(hp, perfect ? 200 : 120, { speed: 4, up: 1.4, heat: 1, life: 0.95 });
            this.shocks.emit(hp.clone(), { size: 0.75, color: 0xffe2a0, life: 0.6 });
            this.shocks.emit(hp.clone(), { size: 0.4, color: 0xff8a3a, life: 0.45 });
            w.addShake(0.045);
            w.flash(perfect ? 0.32 : 0.16);
            this.blade.heavyHit(v, prog);
          } else {
            this.audio.anvil(now, 0.8 + 0.2 * v, 0.9 + n.pos * 0.3, perfect ? 1.2 : 0.7);
            this.sparks.emit(hp, perfect ? 85 : 36, { speed: 2.8, up: 1.3, heat: 1 });
            this.shocks.emit(hp.clone(), { color: perfect ? 0xffd27a : 0xff8a3a, size: perfect ? 0.32 : 0.2 });
            w.addShake(perfect ? 0.014 : 0.007);
            if (perfect) w.flash(0.07);
            this.blade.forgeHit(n.pos, v, prog);
          }
          this.blade.heat = Math.min(1, this.blade.heat + 0.02);
        } else {
          this.blade.forgeMiss(n.pos, prog);
          if (opts.input) {
            this.hammerStrike();
            this.audio.thud(now, heavy ? 0.9 : 0.6);
          }
          this.puffs.emit(hp, { count: 2, color: 0x2a2420, size: 0.16, op: 0.55, life: 1.3, speed: 0.3 });
        }
        break;
      }
      case 'flip': {
        if (hit) {
          this.blade.rollTarget += Math.PI * n.dir;
          this.audio.shing(now, 0.7, n.dir);
          this.sparks.emit(this.blade.surfacePoint(this.slideU), perfect ? 30 : 14, { speed: 1.6, up: 1.1, heat: 0.65 });
          this.shocks.emit(pt.clone(), { flat: false, quat: w.camera.quaternion, size: 0.22, color: 0xffe2a0 });
        } else {
          if (opts.input) this.audio.thud(now, 0.4);
          this.blade.forgeMiss(0.15 + Math.random() * 0.7, this.forgeDone / this.forgeTotal);
        }
        break;
      }
      case 'quench': {
        this.quenchHeat = 0.92 * (1 - (n.idx + 1) / n.count);
        if (hit) {
          const c = V(POS.trough.x, w.waterY, POS.trough.z);
          for (let k = 0; k < (perfect ? 8 : 4); k++) this.puffs.emit(c.clone().add(V((Math.random() - 0.5) * 1.3, 0.05, 0)), { count: 1, size: 0.4, op: 0.4, life: 2.4, speed: 0.8, spread: 0.3 });
          this.audio.bell(now, perfect ? 81 : 76, 0.35);
          w.troughLight.intensity = perfect ? 9 : 5;
        }
        if (n.idx === n.count - 1) this.finalizeQuench();
        break;
      }
      case 'grind': {
        this.grindDone++;
        if (hit) this.grindSum += v;
        const prog = this.grindDone / this.grindNotes.length;
        const gp = this.blade.surfacePoint(n.toU);
        if (hit) {
          this.audio.grind(now, 0.75, true);
          this.sparks.emit(gp, perfect ? 55 : 24, { speed: 2.3, up: 0.8, heat: 0.85, life: 0.55, dir: V(n.dir * 1.1, 0.25, 0.7) });
          this.shocks.emit(gp.clone(), { size: 0.09, color: 0xfff0c0, life: 0.3 });
        } else if (opts.input) this.audio.grind(now, 0.5, false);
        this.blade.grindPass(hit ? v : 0, prog, n.fromU, n.toU);
        this.blade.setPolish(this.grindSum / this.grindNotes.length);
        break;
      }
      case 'engrave': {
        const rp = this.runeNode(n);
        if (hit) {
          this.audio.bell(now, n.midi, perfect ? 0.85 : 0.55);
          this.audio.chisel(now, 0.5);
          this.sparks.emit(pt, perfect ? 16 : 8, { speed: 0.7, up: 1, heat: 1, life: 0.4 });
          this.shocks.emit(pt.clone(), { size: 0.045, color: 0xffd27a, life: 0.35 });
          this.blade.engraveDot(rp);
          const last = this.engraveLast[n.rune];
          if (last && last.idx === n.idx - 1) this.blade.engraveLine(last.rp, rp, v);
          this.engraveLast[n.rune] = { idx: n.idx, rp };
          this.blade.mat.emissiveIntensity = 1.6;
        } else if (opts.input) this.audio.thud(now, 0.25);
        break;
      }
    }
  }

  finalizeQuench() {
    if (this.quenchDone) return;
    this.quenchDone = true;
    const c = this.stats.cat.hard;
    this.blade.setHamon(c[1] ? c[0] / c[1] : 0);
  }

  runeNode(n) {
    if (!n.rp) n.rp = this.blade.runePoint(RUNE_U[n.rune], n.gx, n.gy);
    return n.rp;
  }

  flipPos(dir, out) {
    const cam = this.world.camera;
    const right = _q.copy(cam.quaternion);
    out.set(dir * 0.3, 0, 0).applyQuaternion(right);
    out.y = 0;
    return out.add(V(0, this.world.anvilTop + 0.14, 0));
  }

  quenchGaugePos(out) {
    const cam = this.world.camera.position;
    out.set(POS.trough.x, 1.0, POS.trough.z);
    const dirTo = cam.clone().sub(out).normalize();
    return out.addScaledVector(dirTo, 0.2);
  }

  cuePos(n, out) {
    switch (n.type) {
      case 'bellows': return out.copy(this.world.furnaceMouth).add(V(0, 0.02, 0.12));
      case 'hammer':
      case 'charge': return this.blade.surfacePoint(n.pos, 0, out);
      case 'flip': return this.flipPos(n.dir, out);
      case 'quench': return this.quenchGaugePos(out);
      case 'grind': return this.blade.surfacePoint(n.toU, 0, out);
      case 'engrave': {
        const rp = this.runeNode(n);
        return this.blade.surfacePoint(rp.u, rp.z / this.blade.hw(rp.u), out);
      }
    }
    return out;
  }

  toScreen(p) {
    const v = p.clone().project(this.world.camera);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }

  // ------------------------------------------------------------------ per-frame
  updatePlaying(dt) {
    const t = this.audio.visualTime();
    const W = this.W;
    const w = this.world;

    // misses by timeout
    for (let i = this.first; i < this.N; i++) {
      const n = this.notes[i];
      if (n.t - W.miss > t) break;
      if (n.state === 'pending' && t - n.t > W.miss) this.resolve(n, 'miss', null, { timeout: true });
    }
    if (this.auto) this.autoplay(t);
    if (this.holding && t > this.holding.tEnd + W.good) this.finishHold(this.holding, 'good', null);
    while (this.first < this.N && this.notes[this.first].state === 'done') this.first++;

    // section-driven staging
    const titleSec = this.sectionAt(t + BEAT);
    if (titleSec !== this.lastTitleSec) {
      this.lastTitleSec = titleSec;
      if (titleSec.title) {
        this.ui.phase(titleSec.title, titleSec.sub);
        this.ui.setSection(titleSec.title);
      }
      this.ui.hint(titleSec.hint);
      this.hintUntil = titleSec.start + BAR * 3;
    }
    if (t > this.hintUntil) this.ui.hint('');
    const stSec = this.sectionAt(t + BEAT * 2);
    this.setStation(stSec.station, 1.45);
    const camSec = this.sectionAt(t + BEAT * 1.5);
    const shot = SHOTS[camSec.shot];
    w.target.pos.set(...shot.pos);
    w.target.look.set(...shot.look);
    w.target.fov = shot.fov;
    w.camK = 2.4;
    const cur = this.sectionAt(t);

    // anvil slide: bring the next strike point under the hammer
    if (this.station === 'anvil') {
      const pn = this.posNotes;
      let k = 0;
      while (k < pn.length && pn[k].t <= t) k++;
      const prev = pn[k - 1], next = pn[k];
      let u = this.slideU;
      if (!prev && next) u = next.pos;
      else if (prev && !next) u = prev.pos;
      else if (prev && next) {
        const hold = prev.tEnd ?? prev.t;
        const span = Math.max(0.05, next.t - hold - 0.2);
        u = lerp(prev.pos, next.pos, easeIO(clamp01((t - hold - 0.05) / span)));
      }
      this.slideU = u;
    }

    // charge raise
    const charging = this.holding && this.holding.type === 'charge';
    this.chargeK += ((charging ? 1 : 0) - this.chargeK) * (1 - Math.exp(-dt * (charging ? 6 : 20)));

    // quench dip + steam
    const quenching = this.holding && this.holding.type === 'quench';
    this.dip += ((quenching ? 1 : 0) - this.dip) * (1 - Math.exp(-dt * 14));
    if (quenching) {
      this.steamAcc += dt * 26;
      while (this.steamAcc > 1) {
        this.steamAcc--;
        this.puffs.emit(V(POS.trough.x + (Math.random() - 0.5) * 1.3, w.waterY + 0.02, POS.trough.z + (Math.random() - 0.5) * 0.25), { count: 1, size: 0.28, op: 0.3, life: 1.8, speed: 0.55, spread: 0.05 });
      }
    }
    if (!this.quenchDone && cur.id === 'grind') this.finalizeQuench();

    // heat model
    const b = this.blade;
    const sid = stSec.id;
    if (sid === 'countin' || sid === 'bellows') b.heat = Math.min(1, b.heat + dt * 0.025);
    else if (sid === 'forge1' || sid === 'forge2') {
      const target = 0.55 + 0.45 * Math.min(this.stats.combo / 24, 1);
      b.heat += (target - b.heat) * (1 - Math.exp(-dt * 1.2));
    } else if (sid === 'quench') {
      if (cur.id !== 'quench') b.heat += (0.95 - b.heat) * (1 - Math.exp(-dt * 2));
      else if (quenching) b.heat += (this.quenchHeat * 0.6 - b.heat) * (1 - Math.exp(-dt * 3));
      else b.heat += (Math.max(this.quenchHeat, 0.15) - b.heat) * (1 - Math.exp(-dt * 1.5));
    } else b.heat += (0 - b.heat) * (1 - Math.exp(-dt * 3));
    if (cur.id === 'engrave' || cur.id === 'outro') b.mat.emissiveIntensity = lerp(b.mat.emissiveIntensity, 1.1, 1 - Math.exp(-dt * 2));

    // engrave camera follows the current rune
    if (camSec.id === 'engrave' || camSec.id === 'outro') {
      let r = 3;
      for (let i = this.first; i < this.N; i++) if (this.notes[i].type === 'engrave') { r = this.notes[i].rune; break; }
      const off = (RUNE_U[r] - 0.5) * b.L;
      w.target.pos.x += off;
      w.target.look.x += off;
    }

    this.ui.setProgress(clamp01(t / SONG_END));
    this.stageCommon(dt);
    this.updateCues(t);

    if (t >= SONG_END - BAR) this.beginReveal();
  }

  stageCommon(dt) {
    this.applyPose();
    this.blade.update(dt, this.world.time);
    this.blade.root.updateMatrixWorld(true);
    this.updateHammer(dt);
    this.bellowsT += dt;
    const bt = this.bellowsT;
    this.world.setBellows(bt < 0.1 ? bt / 0.1 : Math.max(0, 1 - (bt - 0.1) / 0.45));
  }

  updateCues(t) {
    const cues = this.cues;
    const A = this.W.approach;
    const cam = this.world.camera;
    cues.begin();
    let gaugeNote = null;
    for (let i = Math.max(0, this.first - 24); i < this.N; i++) {
      const n = this.notes[i];
      const preview = n.type === 'engrave' ? 1.7 : 0;
      if (n.t - A - preview > t) break;
      if (n.type === 'quench') {
        if (!gaugeNote && (n.state !== 'done' || t - n.doneAt < 0.4)) gaugeNote = n;
        if (n.state === 'done' && t - n.doneAt >= 0.4) gaugeNote = gaugeNote || null;
        continue;
      }
      let age = 0;
      if (n.state === 'done') {
        age = t - n.doneAt;
        if (age > 0.35) continue;
      }
      const ring = cues.ring(n.id);
      const u = ring.u;
      const p = this.cuePos(n, ring.mesh.position);
      let R = 0.05;
      let flat = true;
      u.uColor.value.setRGB(1, 0.78, 0.3);
      u.uCore.value = 0.6;
      switch (n.type) {
        case 'bellows': R = 0.09; flat = false; break;
        case 'hammer': R = 0.05; break;
        case 'charge': R = 0.075; u.uColor.value.setRGB(1, 0.92, 0.75); break;
        case 'flip': R = 0.065; flat = false; break;
        case 'grind': R = 0.042; u.uColor.value.setRGB(1, 0.86, 0.55); break;
        case 'engrave': R = 0.009; break;
      }
      if (flat) ring.mesh.rotation.set(-Math.PI / 2, 0, 0);
      else ring.mesh.quaternion.copy(cam.quaternion);
      ring.mesh.scale.setScalar(R * u.uScale.value);
      const a = (n.t - t) / A;
      if (n.state === 'done') {
        const f = age / 0.35;
        u.uApproach.value = 0;
        u.uFill.value = n.type === 'charge' && n.result !== 'miss' ? 1 : 0;
        u.uHit.value = n.result === 'miss' ? 0 : 1 - f;
        u.uMiss.value = n.result === 'miss' ? 1 : 0;
        u.uOpacity.value = (1 - f) * (n.result === 'miss' ? 0.6 : 1);
        ring.mesh.scale.multiplyScalar(n.result === 'miss' ? 1 : 1 + f * 0.6);
      } else if (n.state === 'holding') {
        u.uApproach.value = 0;
        u.uFill.value = clamp01((t - n.t) / (n.tEnd - n.t));
        u.uCore.value = 1;
        u.uHit.value = 0.4;
        u.uOpacity.value = 1;
      } else if (a > 1) {
        // engrave preview: faint node
        u.uApproach.value = 0;
        u.uFill.value = 0;
        u.uOpacity.value = 0.3 * clamp01((A + preview - (n.t - t)) / 0.5);
        u.uCore.value = 0.3;
      } else {
        u.uApproach.value = 1 + Math.max(0, a) * 2.4;
        u.uFill.value = 0;
        u.uOpacity.value = clamp01((1 - a) * 4);
        u.uHit.value = 0;
      }
      if (n.type === 'flip' || n.type === 'grind') {
        const s = cues.arrow(n.id, n.dir);
        s.position.copy(p);
        if (n.type === 'grind') s.position.y += 0.07;
        const sc = n.type === 'flip' ? 0.1 : 0.075;
        s.scale.set(sc, sc, 1);
        s.material.opacity = u.uOpacity.value;
      }
    }
    cues.end();

    // quench temperature gauge
    const g = cues.gauge;
    const gu = cues.gaugeMat.uniforms;
    const qs = this.sections.find((s) => s.id === 'quench');
    if (gaugeNote && t > qs.start - BEAT && t < qs.end) {
      g.visible = true;
      this.quenchGaugePos(g.position);
      g.quaternion.copy(cam.quaternion);
      g.scale.setScalar(0.42);
      const n = gaugeNote;
      const idx = this.quenchNotes.indexOf(n);
      const prevEnd = idx > 0 ? this.quenchNotes[idx - 1].tEnd : n.t - A * 1.6;
      const app = Math.max(0.15, n.t - prevEnd);
      const target = 0.55;
      gu.uTarget.value = target;
      gu.uTargetW.value = 0.06;
      if (n.state === 'pending') {
        gu.uPointer.value = target * clamp01(1 - (n.t - t) / app);
        gu.uFill.value = 0;
      } else if (n.state === 'holding') {
        gu.uPointer.value = target;
        gu.uFill.value = clamp01((t - n.t) / (n.tEnd - n.t));
      } else {
        gu.uPointer.value = target;
        gu.uFill.value = n.result === 'miss' ? 0 : 1;
      }
      gu.uPulse.value = Math.abs(gu.uPointer.value - target) < 0.04 ? 0.6 + Math.sin(t * 30) * 0.3 : 0;
      gu.uOpacity.value = Math.min(1, gu.uOpacity.value + 0.08);
    } else {
      gu.uOpacity.value = Math.max(0, gu.uOpacity.value - 0.06);
      g.visible = gu.uOpacity.value > 0;
    }

    // whetstone rides the blade during grind
    const ws = this.world.whetstone;
    const gs = this.sections.find((s) => s.id === 'grind');
    ws.visible = this.station === 'bench' && !this.trans && t > gs.start - BEAT && t < gs.end;
    if (ws.visible) {
      const gn = this.grindNotes;
      let k = 0;
      while (k < gn.length && gn[k].t <= t) k++;
      const prevU = k > 0 ? gn[k - 1].toU : 0.1;
      const prevT = k > 0 ? gn[k - 1].t : gn[0].t - BEAT * 2;
      const nextU = k < gn.length ? gn[k].toU : prevU;
      const nextT = k < gn.length ? gn[k].t : prevT + 1;
      const f = easeIO(clamp01((t - prevT) / (nextT - prevT)));
      const u = lerp(prevU, nextU, f);
      this.blade.surfacePoint(u, 0, ws.position);
      ws.position.y += 0.024;
      ws.rotation.set(0, Math.sin(t * 9) * 0.03, 0);
    }
  }

  // ------------------------------------------------------------------ reveal
  beginReveal() {
    if (this.state !== 'playing') return;
    this.state = 'reveal';
    this.cues.clear();
    this.cues.gaugeMat.uniforms.uOpacity.value = 0;
    this.world.whetstone.visible = false;
    this.ui.show('none');
    const s = this.stats;
    const attrs = {};
    for (const k of ['tough', 'hard', 'sharp', 'spirit']) attrs[k] = s.cat[k][1] ? s.cat[k][0] / s.cat[k][1] : 1;
    const overall = (attrs.tough + attrs.hard + attrs.sharp + attrs.spirit) / 4;
    const grade = overall > 0.92 ? 3 : overall > 0.75 ? 2 : overall > 0.5 ? 1 : 0;
    const G = GRADES[grade];
    const score = this.score();
    const bestKey = `bs.best.${this.diffId}`;
    const best = Number(localStorage.getItem(bestKey) || 0);
    if (score > best) localStorage.setItem(bestKey, score);
    this.result = {
      grade, gradeName: G.name, name: G.pool[Math.floor(Math.random() * G.pool.length)], flavor: G.flavor,
      attrs, score, record: score > best && best > 0, maxCombo: s.maxCombo, counts: { perfect: s.perfect, good: s.good, miss: s.miss },
    };
    this.finalizeQuench();
    this.blade.p = 1;
    this.blade.dirty = true;
    this.blade.setHilt(grade);
    this.blade.setPolish(Math.max(this.blade.polish, 0.12));
    this.blade.mat.envMapIntensity = 2.6;
    this.runeBase = 0.25 + 2.4 * attrs.spirit;
    this.spin = 0;
    this.setStation('pedestal', 2.2);
    this.world.setShot('reveal', 1.0);
    this.revealT0 = this.world.time;
    this.revealStep = 0;
  }

  updateReveal(dt) {
    const w = this.world;
    const e = w.time - this.revealT0;
    this.spin += dt * 0.45;
    this.blade.heat += (0 - this.blade.heat) * (1 - Math.exp(-dt * 3));
    this.blade.mat.emissiveIntensity = this.runeBase * (0.85 + 0.15 * Math.sin(w.time * 2.2));
    if (e > 1.4) {
      w.revealSpot.intensity += (110 - w.revealSpot.intensity) * (1 - Math.exp(-dt * 2));
      w.key.intensity += (5 - w.key.intensity) * (1 - Math.exp(-dt * 2));
    }
    if (this.revealStep === 0 && e > 1.6) {
      this.revealStep = 1;
      this.audio.reveal(this.audio.now());
      w.flash(0.3);
      this.aura.points.visible = this.result.grade >= 1;
      this.aura.mat.uniforms.uBoost.value = [0, 0.5, 1, 1.8][this.result.grade];
      const top = this.blade.root.position.clone();
      this.sparks.emit(top, 60, { speed: 1.2, up: 1.5, heat: 1, life: 1.2 });
    }
    if (this.revealStep === 1 && e > 3.0) {
      this.revealStep = 2;
      this.ui.showResult(this.result);
      this.state = 'result';
      setTimeout(() => this.audio.seal(this.audio.now()), 300);
    }
    this.stageCommon(dt);
  }

  // ------------------------------------------------------------------ loop
  loop() {
    requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    const w = this.world;
    w.update(dt);
    if (this.state === 'menu') {
      this.updateMenu(dt);
      this.stageCommon(dt);
    } else if (this.state === 'playing') this.updatePlaying(dt);
    else if (this.state === 'reveal' || this.state === 'result') this.updateReveal(dt);
    else if (this.state === 'paused') this.stageCommon(0);
    this.sparks.update(dt);
    this.embers.update(dt);
    this.dust.update(dt);
    this.aura.update(dt);
    this.puffs.update(dt);
    this.shocks.update(dt);
    w.render();
    if (++this.frames === 3) {
      this.ui.ready();
      this.ui.show('menu');
    }
  }
}

window.__game = new Game();
