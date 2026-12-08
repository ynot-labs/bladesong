// Particle systems: spark streaks, embers/dust, steam & smoke, shockwave rings.
import * as THREE from 'three';
import { softDot, smokeTex } from './textures.js';

export class Sparks {
  constructor(scene, max = 1600) {
    this.max = max;
    this.p = new Float32Array(max * 3);
    this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.heat = new Float32Array(max);
    this.pos = new Float32Array(max * 6);
    this.col = new Float32Array(max * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const m = new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.lines = new THREE.LineSegments(g, m);
    this.lines.frustumCulled = false;
    scene.add(this.lines);
    this.cursor = 0;
  }

  emit(origin, count, { speed = 3, up = 1.2, spread = 1, heat = 1, life = 0.7, dir = null } = {}) {
    for (let k = 0; k < count; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      this.p[i * 3] = origin.x;
      this.p[i * 3 + 1] = origin.y;
      this.p[i * 3 + 2] = origin.z;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.9);
      let vx = Math.cos(a) * s * spread, vz = Math.sin(a) * s * spread, vy = (Math.random() * 0.8 + 0.2) * up * s;
      if (dir) { vx += dir.x * s; vy += dir.y * s; vz += dir.z * s; }
      this.v[i * 3] = vx;
      this.v[i * 3 + 1] = vy;
      this.v[i * 3 + 2] = vz;
      const l = life * (0.4 + Math.random() * 0.8);
      this.life[i] = l;
      this.maxLife[i] = l;
      this.heat[i] = heat * (0.7 + Math.random() * 0.3);
    }
  }

  update(dt) {
    const P = this.p, V = this.v, pos = this.pos, col = this.col;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        col[i * 6] = col[i * 6 + 1] = col[i * 6 + 2] = col[i * 6 + 3] = col[i * 6 + 4] = col[i * 6 + 5] = 0;
        continue;
      }
      this.life[i] -= dt;
      V[i * 3 + 1] -= 6.5 * dt;
      V[i * 3] *= 1 - 0.8 * dt;
      V[i * 3 + 2] *= 1 - 0.8 * dt;
      P[i * 3] += V[i * 3] * dt;
      P[i * 3 + 1] += V[i * 3 + 1] * dt;
      P[i * 3 + 2] += V[i * 3 + 2] * dt;
      if (P[i * 3 + 1] < 0.01) {
        P[i * 3 + 1] = 0.01;
        V[i * 3 + 1] *= -0.35;
        V[i * 3] *= 0.6;
        V[i * 3 + 2] *= 0.6;
      }
      const f = Math.max(0, this.life[i] / this.maxLife[i]);
      const h = this.heat[i] * f;
      const r = Math.min(1, 0.6 + h), g = Math.min(1, h * 1.1) * 0.85, b = Math.max(0, h - 0.5) * 0.9;
      const k = 3.0 * f + 0.4;
      const tail = 0.022 + 0.01 * this.heat[i];
      pos[i * 6] = P[i * 3];
      pos[i * 6 + 1] = P[i * 3 + 1];
      pos[i * 6 + 2] = P[i * 3 + 2];
      pos[i * 6 + 3] = P[i * 3] - V[i * 3] * tail;
      pos[i * 6 + 4] = P[i * 3 + 1] - V[i * 3 + 1] * tail;
      pos[i * 6 + 5] = P[i * 3 + 2] - V[i * 3 + 2] * tail;
      col[i * 6] = r * k; col[i * 6 + 1] = g * k; col[i * 6 + 2] = b * k;
      col[i * 6 + 3] = r * k * 0.15; col[i * 6 + 4] = g * k * 0.1; col[i * 6 + 5] = 0;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

// ambient floating points (embers rising from furnace, dust in moonlight)
export class Floaters {
  constructor(scene, { count, box, color, size, rise, flicker = 1, additive = true }) {
    this.count = count;
    this.box = box;
    this.rise = rise;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this._spawn(pos, i, true);
      seed[i] = Math.random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.geo = g;
    this.pos = pos;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uFlicker: { value: flicker }, uBoost: { value: 1 } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float seed; uniform float uTime; uniform float uSize; uniform float uFlicker; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          float fl = mix(1.0, 0.5 + 0.5*sin(uTime*(3.0+fract(seed)*4.0) + seed), uFlicker);
          vA = fl; gl_PointSize = uSize * (0.6 + fract(seed*7.3)) * 300.0 / -mv.z; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uBoost; varying float vA;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor * a * vA * uBoost, a * vA); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.t = 0;
  }
  _spawn(pos, i, anywhere) {
    const b = this.box;
    pos[i * 3] = b.min.x + Math.random() * (b.max.x - b.min.x);
    pos[i * 3 + 1] = anywhere ? b.min.y + Math.random() * (b.max.y - b.min.y) : b.min.y;
    pos[i * 3 + 2] = b.min.z + Math.random() * (b.max.z - b.min.z);
  }
  update(dt) {
    this.t += dt;
    this.mat.uniforms.uTime.value = this.t;
    const p = this.pos;
    for (let i = 0; i < this.count; i++) {
      p[i * 3 + 1] += this.rise * dt * (0.5 + (i % 7) / 7);
      p[i * 3] += Math.sin(this.t * 0.7 + i) * 0.05 * dt;
      p[i * 3 + 2] += Math.cos(this.t * 0.5 + i * 1.3) * 0.05 * dt;
      if (p[i * 3 + 1] > this.box.max.y || p[i * 3 + 1] < this.box.min.y) this._spawn(p, i, false);
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

export class Puffs {
  constructor(scene, max = 90) {
    const tex = smokeTex();
    this.items = [];
    for (let i = 0; i < max; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.items.push({ s, life: 0, max: 1, v: new THREE.Vector3(), grow: 1, op: 0.4 });
    }
    this.cursor = 0;
  }
  emit(p, { count = 1, color = 0xffffff, size = 0.3, life = 2, speed = 0.4, spread = 0.15, op = 0.35, grow = 1.2 } = {}) {
    for (let k = 0; k < count; k++) {
      const it = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.items.length;
      it.s.visible = true;
      it.s.position.set(p.x + (Math.random() - 0.5) * spread, p.y, p.z + (Math.random() - 0.5) * spread);
      it.s.scale.setScalar(size * (0.7 + Math.random() * 0.6));
      it.s.material.color.set(color);
      it.s.material.rotation = Math.random() * Math.PI * 2;
      it.v.set((Math.random() - 0.5) * 0.2, speed * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * 0.2);
      it.life = it.max = life * (0.7 + Math.random() * 0.6);
      it.grow = grow;
      it.op = op;
    }
  }
  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) {
        if (it.s.visible) it.s.visible = false;
        continue;
      }
      it.life -= dt;
      const f = it.life / it.max;
      it.s.position.addScaledVector(it.v, dt);
      it.v.multiplyScalar(1 - 0.5 * dt);
      const sc = it.s.scale.x * (1 + it.grow * dt);
      it.s.scale.set(sc, sc, sc);
      it.s.material.opacity = it.op * Math.sin(Math.PI * Math.min(1, (1 - f) * 4)) * f;
      it.s.material.rotation += dt * 0.2;
    }
  }
}

export class Shockwaves {
  constructor(scene, max = 16) {
    this.items = [];
    const geo = new THREE.RingGeometry(0.8, 1, 64);
    for (let i = 0; i < max; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, m);
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, life: 0, max: 1, size: 1 });
    }
    this.cursor = 0;
    this.glow = softDot('rgba(255,240,200,1)', 'rgba(255,140,40,0)');
  }
  emit(p, { color = 0xffd27a, size = 0.4, life = 0.45, flat = true, quat = null } = {}) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.mesh.position.copy(p);
    if (quat) it.mesh.quaternion.copy(quat);
    else if (flat) it.mesh.rotation.set(-Math.PI / 2, 0, 0);
    it.mesh.material.color.set(color);
    it.mesh.visible = true;
    it.life = it.max = life;
    it.size = size;
  }
  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) {
        it.mesh.visible = false;
        continue;
      }
      it.life -= dt;
      const f = 1 - it.life / it.max;
      const s = it.size * (0.15 + Math.pow(f, 0.5));
      it.mesh.scale.set(s, s, s);
      it.mesh.material.opacity = (1 - f) * 1.4;
    }
  }
}
