// The sword: deformable procedural geometry + living material (heat, scale, hamon, polish, runes).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cordTex } from './textures.js';

const N = 80;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

export function blackbody(t, out = new THREE.Color()) {
  const stops = [
    [0.0, [0.0, 0.0, 0.0]],
    [0.25, [0.6, 0.03, 0.0]],
    [0.5, [1.0, 0.27, 0.03]],
    [0.75, [1.0, 0.62, 0.17]],
    [1.0, [1.0, 0.93, 0.72]],
  ];
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const f = (t - t0) / (t1 - t0);
      return out.setRGB(lerp(c0[0], c1[0], f), lerp(c0[1], c1[1], f), lerp(c0[2], c1[2], f));
    }
  }
  return out.setRGB(1, 0.93, 0.72);
}

export class Blade {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.roll = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.roll);
    this.roll.add(this.body);
    scene.add(this.root);

    this.rollTarget = 0;
    this.dent = new Float32Array(N + 1);
    this.bend = new Float32Array(N + 1);

    this._canvases();
    this._material();
    this._geometry();
    this._tang();
    this.light = new THREE.PointLight(0xff7a2a, 0, 2.6, 1.7);
    this.root.add(this.light);
    this.reset();
  }

  reset(p = 0) {
    this.p = p;
    this.heat = 0.85;
    this.spot = 0;
    this.spotU = 0.5;
    this.oxide = 1;
    this.polish = 0;
    this.hardQ = 0;
    this.rollTarget = 0;
    this.roll.rotation.x = 0;
    this.scratches = [];
    let a = 0, b = 0;
    for (let i = 0; i <= N; i++) {
      a = a * 0.82 + (Math.random() - 0.5) * 0.9;
      b = b * 0.9 + (Math.random() - 0.5) * 0.35;
      this.dent[i] = a;
      this.bend[i] = b;
    }
    this.hilt.visible = false;
    this.tang.visible = true;
    this.rctx.fillStyle = '#000';
    this.rctx.fillRect(0, 0, this.rc.width, this.rc.height);
    this.runeTex.needsUpdate = true;
    this._drawBase(false);
    this.composite();
    this.setPolish(0);
    this.mat.emissiveIntensity = 0;
    this.dirty = true;
    this.update(0);
  }

  get L() {
    return lerp(0.82, 1.45, smooth(this.p));
  }
  hw(u) {
    const sp = smooth(this.p);
    let s = 0.044 * (1 - 0.2 * u);
    if (u > 0.86) s *= Math.pow(Math.max(0, Math.cos(((u - 0.86) / 0.14) * Math.PI * 0.5)), 0.75);
    let bl = 0.056;
    if (u > 0.9) bl *= lerp(1, 0.55, (u - 0.9) / 0.1);
    return lerp(bl, s, sp);
  }
  ht(u) {
    const sp = smooth(this.p);
    let s = 0.0078 * (1 - 0.35 * u);
    if (u > 0.86) s *= Math.pow(Math.max(0, Math.cos(((u - 0.86) / 0.14) * Math.PI * 0.5)), 0.6);
    return lerp(0.024, s, sp);
  }
  edge(u) {
    const sp = smooth(this.p);
    return lerp(0.018, 0.0009, sp) * (u > 0.97 ? (1 - u) / 0.03 : 1);
  }
  _dy(i) {
    return this.dent[i] * 0.011 * (1 - 0.35 * this.p);
  }
  _dz(i) {
    return this.bend[i] * 0.022;
  }

  _geometry() {
    const verts = 6 * (N + 1) * 2;
    this.pos = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const idx = [];
    const vMap = [[0, 0.5], [0.5, 1], [1, 1], [1, 0.5], [0.5, 0], [0, 0]];
    for (let f = 0; f < 6; f++) {
      for (let i = 0; i <= N; i++) {
        const base = (f * (N + 1) + i) * 2;
        uv[base * 2] = i / N;
        uv[base * 2 + 1] = vMap[f][0];
        uv[(base + 1) * 2] = i / N;
        uv[(base + 1) * 2 + 1] = vMap[f][1];
        if (i < N) {
          const a = base, b = base + 1, a2 = base + 2, b2 = base + 3;
          idx.push(a, b, a2, b, b2, a2);
        }
      }
    }
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.body.add(this.mesh);
  }

  _rebuild() {
    const L = this.L;
    const P = this.pos;
    const cs = new Array(6);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const x = u * L;
      const hw = this.hw(u);
      const ht = this.ht(u) * (1 + this.dent[i] * 0.12 * (1 - this.p));
      const e = Math.min(this.edge(u), ht * 0.95);
      const dy = this._dy(i), dz = this._dz(i);
      cs[0] = [x, dy + e, dz - hw];
      cs[1] = [x, dy + ht, dz];
      cs[2] = [x, dy + e, dz + hw];
      cs[3] = [x, dy - e, dz + hw];
      cs[4] = [x, dy - ht, dz];
      cs[5] = [x, dy - e, dz - hw];
      for (let f = 0; f < 6; f++) {
        const A = cs[f], B = cs[(f + 1) % 6];
        const base = (f * (N + 1) + i) * 2 * 3;
        P[base] = A[0]; P[base + 1] = A[1]; P[base + 2] = A[2];
        P[base + 3] = B[0]; P[base + 4] = B[1]; P[base + 5] = B[2];
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    this.tang.position.set(-0.1, this._dy(0), this._dz(0));
    this.dirty = false;
  }

  _tang() {
    const ironM = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.7, roughness: 0.6 });
    this.tang = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.022), ironM);
    this.tang.castShadow = true;
    this.body.add(this.tang);

    const h = (this.hilt = new THREE.Group());
    this.guardMat = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 1, roughness: 0.3 });
    const guard = new THREE.Mesh(new RoundedBoxGeometry(0.035, 0.05, 0.19, 3, 0.012), this.guardMat);
    guard.position.x = -0.012;
    const gripMat = (this.gripMat = new THREE.MeshStandardMaterial({ map: cordTex(), roughness: 0.85, color: 0xffffff }));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.2, 18), gripMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = -0.13;
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.018, 18), this.guardMat);
    ferrule.rotation.z = Math.PI / 2;
    ferrule.position.x = -0.035;
    const pommelMat = (this.pommelMat = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 1, roughness: 0.3, emissive: 0x000000 }));
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), pommelMat);
    pommel.scale.set(0.8, 1, 1.15);
    pommel.position.x = -0.245;
    const cap = ferrule.clone();
    cap.position.x = -0.225;
    h.add(guard, grip, ferrule, pommel, cap);
    h.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    h.visible = false;
    this.body.add(h);
  }

  setHilt(grade) {
    const looks = [
      { guard: 0x4a4744, metal: 0.8, rough: 0.6, grip: 0x6b5a48, pommel: 0x4a4744, glow: 0x000000 },
      { guard: 0x6c7076, metal: 1, rough: 0.35, grip: 0x777777, pommel: 0x6c7076, glow: 0x000000 },
      { guard: 0xb08d57, metal: 1, rough: 0.3, grip: 0x9a4a3a, pommel: 0xb08d57, glow: 0x000000 },
      { guard: 0xe8c068, metal: 1, rough: 0.2, grip: 0x8a2a24, pommel: 0x5fd4a8, glow: 0x1c6a50 },
    ][grade];
    this.guardMat.color.set(looks.guard);
    this.guardMat.metalness = looks.metal;
    this.guardMat.roughness = looks.rough;
    this.gripMat.color.set(looks.grip);
    this.pommelMat.color.set(looks.pommel);
    this.pommelMat.emissive.set(looks.glow);
    this.pommelMat.roughness = grade === 3 ? 0.15 : looks.rough;
    this.pommelMat.metalness = grade === 3 ? 0.2 : 1;
    this.hilt.position.set(0, this._dy(0), this._dz(0));
    this.hilt.visible = true;
    this.tang.visible = false;
  }

  _canvases() {
    const mk = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return c;
    };
    this.cc = mk(2048, 128);
    this.cctx = this.cc.getContext('2d');
    this.bc = mk(2048, 128);
    this.bctx = this.bc.getContext('2d');
    this.oc = mk(1024, 64);
    const o = this.oc.getContext('2d');
    o.fillStyle = '#17110d';
    o.fillRect(0, 0, 1024, 64);
    for (let i = 0; i < 2600; i++) {
      o.fillStyle = ['#0b0806', '#2a1d15', '#3a281b', '#221a16'][i % 4];
      o.globalAlpha = 0.3 + Math.random() * 0.6;
      const s = 2 + Math.random() * 10;
      o.beginPath();
      o.ellipse(Math.random() * 1024, Math.random() * 64, s, s * 0.5, 0, 0, Math.PI * 2);
      o.fill();
    }
    o.globalAlpha = 1;
    this.rc = mk(2048, 128);
    this.rctx = this.rc.getContext('2d');

    this.colorTex = new THREE.CanvasTexture(this.cc);
    this.colorTex.colorSpace = THREE.SRGBColorSpace;
    this.colorTex.anisotropy = 8;
    this.runeTex = new THREE.CanvasTexture(this.rc);
    this.runeTex.colorSpace = THREE.SRGBColorSpace;
  }

  _material() {
    this.uHeat = { value: 0 };
    this.uSpot = { value: new THREE.Vector2(0.5, 0) };
    this.uTime = { value: 0 };
    const m = (this.mat = new THREE.MeshStandardMaterial({
      map: this.colorTex,
      emissiveMap: this.runeTex,
      emissive: new THREE.Color(1.0, 0.72, 0.32),
      emissiveIntensity: 0,
      metalness: 0.6,
      roughness: 0.75,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    }));
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uHeat = this.uHeat;
      sh.uniforms.uSpot = this.uSpot;
      sh.uniforms.uTime = this.uTime;
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uHeat; uniform vec2 uSpot; uniform float uTime;
          vec3 bb(float t){
            vec3 c = mix(vec3(0.0), vec3(0.6,0.03,0.0), smoothstep(0.0,0.25,t));
            c = mix(c, vec3(1.0,0.27,0.03), smoothstep(0.25,0.5,t));
            c = mix(c, vec3(1.0,0.62,0.17), smoothstep(0.5,0.75,t));
            c = mix(c, vec3(1.0,0.93,0.72), smoothstep(0.75,1.0,t));
            return c;
          }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.rgb *= 1.0 - 0.75 * clamp(uHeat * 1.5, 0.0, 1.0);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float hu = vMapUv.x;
            float hn = 0.86 + 0.14 * sin(hu * 47.0 + uTime * 2.7) * sin(hu * 11.0 - uTime * 1.3 + vMapUv.y * 6.0);
            float hh = uHeat * (0.8 + 0.2 * smoothstep(1.0, 0.25, hu)) + uSpot.y * exp(-pow((hu - uSpot.x) * 10.0, 2.0));
            hh = clamp(hh, 0.0, 1.15);
            totalEmissiveRadiance += bb(hh) * (0.2 + 1.5 * hh * hh) * hn;
          }`
        );
    };
  }

  _drawBase(withHamon, q = 1) {
    const c = this.bctx, W = 2048, H = 128;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#c9d0d6');
    g.addColorStop(0.5, '#848c94');
    g.addColorStop(1, '#c9d0d6');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      c.fillRect(Math.random() * W, Math.random() * H, 6 + Math.random() * 30, 1);
    }
    c.fillStyle = 'rgba(40,46,52,0.55)';
    c.fillRect(0, H * 0.47, W * 0.8, H * 0.06);
    if (withHamon) {
      const rnd = Math.random;
      const freq = 0.018 + rnd() * 0.006;
      const amp = 7 + q * 4;
      const jag = (1 - q) * 14;
      const ph = rnd() * 6;
      const line = [];
      let n = 0;
      for (let x = 0; x <= W; x += 4) {
        n = n * 0.7 + (rnd() - 0.5) * jag;
        line.push(26 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 2.7) * amp * 0.25 + n);
      }
      c.save();
      c.filter = `blur(${1 + q * 2}px)`;
      for (const mirror of [false, true]) {
        c.beginPath();
        c.moveTo(0, mirror ? H : 0);
        line.forEach((y, k) => c.lineTo(k * 4, mirror ? H - y : y));
        c.lineTo(W, mirror ? H : 0);
        c.closePath();
        c.fillStyle = 'rgba(240,246,250,0.75)';
        c.fill();
        c.beginPath();
        line.forEach((y, k) => (k ? c.lineTo(k * 4, mirror ? H - y : y) : c.moveTo(0, mirror ? H - y : y)));
        c.strokeStyle = 'rgba(255,255,255,0.9)';
        c.lineWidth = 2;
        c.stroke();
      }
      c.restore();
      if (q < 0.5) {
        const cracks = Math.round((0.5 - q) * 24);
        c.strokeStyle = 'rgba(15,10,8,0.9)';
        c.lineWidth = 1.5;
        for (let i = 0; i < cracks; i++) {
          let x = rnd() * W * 0.95;
          const top = rnd() < 0.5;
          let y = top ? 0 : H;
          c.beginPath();
          c.moveTo(x, y);
          for (let s = 0; s < 5; s++) {
            x += (rnd() - 0.5) * 14;
            y += (top ? 1 : -1) * (4 + rnd() * 8);
            c.lineTo(x, y);
          }
          c.stroke();
        }
      }
    }
  }

  composite() {
    const c = this.cctx;
    c.globalAlpha = 1;
    c.drawImage(this.bc, 0, 0);
    if (this.oxide > 0.01) {
      c.globalAlpha = this.oxide;
      c.drawImage(this.oc, 0, 0, 2048, 128);
      c.globalAlpha = 1;
    }
    c.strokeStyle = 'rgba(20,16,14,0.8)';
    c.lineWidth = 1.2;
    for (const s of this.scratches) {
      c.beginPath();
      c.moveTo(s[0], s[1]);
      c.lineTo(s[2], s[3]);
      c.stroke();
    }
    this.colorTex.needsUpdate = true;
  }

  gauss(i, u, w = 0.07) {
    const d = i / N - u;
    return Math.exp(-(d * d) / (2 * w * w));
  }

  forgeHit(u, value, progress) {
    for (let i = 0; i <= N; i++) {
      const g = this.gauss(i, u, 0.09);
      this.dent[i] *= 1 - value * 0.8 * g;
      this.bend[i] *= 1 - value * 0.6 * g;
      this.dent[i] *= 1 - value * 0.05;
      this.bend[i] *= 1 - value * 0.04;
    }
    this.p = progress;
    this.spotU = u;
    this.spot = 0.35 + value * 0.25;
    this.dirty = true;
  }

  forgeMiss(u, progress) {
    const s = Math.random() < 0.5 ? -1 : 1;
    const s2 = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i <= N; i++) {
      const g = this.gauss(i, u, 0.06);
      this.dent[i] += s * 0.55 * g;
      this.bend[i] += s2 * 0.35 * g;
    }
    this.p = progress;
    this.dirty = true;
  }

  heavyHit(value, progress) {
    for (let i = 0; i <= N; i++) {
      this.dent[i] *= 1 - value * 0.35;
      this.bend[i] *= 1 - value * 0.3;
    }
    this.p = progress;
    this.spotU = 0.5;
    this.spot = 0.6;
    this.dirty = true;
  }

  setHamon(q) {
    this.hardQ = q;
    this._drawBase(true, q);
    this.composite();
  }

  grindPass(value, progress, fromU, toU) {
    if (value <= 0) {
      for (let k = 0; k < 4; k++) {
        const x = (Math.min(fromU, toU) + Math.random() * Math.abs(toU - fromU)) * 2048;
        const y = 10 + Math.random() * 108;
        this.scratches.push([x, y, x + 30 + Math.random() * 90, y + (Math.random() - 0.5) * 10]);
      }
    }
    this.oxide = Math.max(0, 1 - progress * 1.05);
    this.composite();
  }

  setPolish(q) {
    this.polish = q;
    this.mat.roughness = lerp(0.8, 0.1, q);
    this.mat.metalness = lerp(0.55, 1.0, q);
  }

  engraveLine(a, b, glow) {
    const c = this.rctx;
    c.save();
    c.lineCap = 'round';
    c.shadowColor = 'rgba(255,200,90,1)';
    c.shadowBlur = 8;
    c.strokeStyle = `rgba(255,${Math.round(180 + glow * 60)},${Math.round(80 + glow * 80)},1)`;
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(a.u * 2048, a.v * 128);
    c.lineTo(b.u * 2048, b.v * 128);
    c.stroke();
    c.restore();
    this.runeTex.needsUpdate = true;
  }
  engraveDot(a) {
    const c = this.rctx;
    c.fillStyle = 'rgba(255,220,140,1)';
    c.beginPath();
    c.arc(a.u * 2048, a.v * 128, 3, 0, Math.PI * 2);
    c.fill();
    this.runeTex.needsUpdate = true;
  }

  // rune-glyph coords -> blade uv + local position (for the finished blade shape)
  runePoint(runeU, gx, gy, size = 0.62) {
    const half = this.hw(runeU) * size;
    const L = this.L;
    const x = runeU * L + gx * half;
    const z = -gy * half;
    const u = x / L;
    const v = 0.5 + 0.5 * (z / this.hw(u));
    return { u, v, x, z };
  }

  localPoint(x, y, z, out = new THREE.Vector3()) {
    out.set(x, y, z);
    return this.body.localToWorld(out);
  }

  surfacePoint(u, lateral = 0, out = new THREE.Vector3()) {
    const i = Math.max(0, Math.min(N, Math.round(u * N)));
    const top = Math.cos(this.roll.rotation.x) >= 0 ? 1 : -1;
    const y = this._dy(i) + top * (this.ht(u) + 0.002);
    const z = this._dz(i) + lateral * this.hw(u);
    return this.localPoint(u * this.L, y, z, out);
  }

  update(dt, time = 0) {
    if (this.dirty) this._rebuild();
    this.uTime.value = time;
    this.spot = Math.max(0, this.spot - dt * 1.6);
    this.uHeat.value = this.heat;
    this.uSpot.value.set(this.spotU, this.spot);
    const r = this.roll.rotation;
    r.x += (this.rollTarget - r.x) * (1 - Math.exp(-dt * 18));
    const hh = Math.min(1, this.heat + this.spot * 0.5);
    blackbody(Math.min(1, hh + 0.15), this.light.color);
    this.light.intensity = hh * hh * 1.3;
    this.light.position.set(this.body.position.x + this.L * 0.5, 0.06, 0);
  }
}
