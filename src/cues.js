// In-world rhythm cues: approach rings, hold-fill arcs, direction arrows, quench temperature gauge.
import * as THREE from 'three';
import { arrowTex } from './textures.js';

const ringVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const ringFrag = `
  uniform vec3 uColor; uniform vec3 uFillColor; uniform float uOpacity; uniform float uApproach; uniform float uFill;
  uniform float uScale; uniform float uHit; uniform float uCore; uniform float uMiss;
  varying vec2 vUv;
  float band(float r, float c, float w){ return smoothstep(w, 0.0, abs(r - c)); }
  void main(){
    vec2 p = (vUv - 0.5) * 2.0 * uScale;
    float r = length(p);
    float a = atan(p.x, p.y) / 6.2831853; if (a < 0.0) a += 1.0;
    vec3 col = vec3(0.0); float alpha = 0.0;
    // target ring
    float t = band(r, 1.0, 0.07) + band(r, 1.0, 0.3) * 0.25;
    col += mix(uColor, vec3(1.0), 0.3) * t * (0.55 + uHit);
    alpha += t * 0.8;
    // inner core
    float core = smoothstep(0.32, 0.0, r) * uCore;
    col += vec3(1.0, 0.95, 0.8) * core; alpha += core;
    // approach ring
    if (uApproach > 0.0) {
      float w = 0.06 + 0.03 * uApproach;
      float ap = band(r, uApproach, w) + band(r, uApproach, w * 5.0) * 0.3;
      col += uColor * ap * 1.6; alpha += ap;
    }
    // hold fill arc
    if (uFill > 0.0) {
      float arc = step(a, uFill) * band(r, 1.35, 0.14);
      float track = band(r, 1.35, 0.1) * 0.25;
      col += uFillColor * (arc * 2.0 + track); alpha += arc + track;
    }
    col = mix(col, vec3(0.35, 0.08, 0.05) * alpha, uMiss);
    gl_FragColor = vec4(col * uOpacity, clamp(alpha, 0.0, 1.0) * uOpacity);
  }`;

const gaugeFrag = `
  uniform float uOpacity; uniform float uPointer; uniform float uTarget; uniform float uTargetW; uniform float uFill; uniform float uPulse;
  varying vec2 vUv;
  vec3 bb(float t){
    vec3 c = mix(vec3(0.15,0.0,0.0), vec3(0.6,0.03,0.0), smoothstep(0.0,0.25,t));
    c = mix(c, vec3(1.0,0.27,0.03), smoothstep(0.25,0.5,t));
    c = mix(c, vec3(1.0,0.62,0.17), smoothstep(0.5,0.75,t));
    c = mix(c, vec3(1.0,0.93,0.72), smoothstep(0.75,1.0,t));
    return c;
  }
  float band(float r, float c, float w){ return smoothstep(w, 0.0, abs(r - c)); }
  void main(){
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float a = atan(p.x, p.y) / 6.2831853; if (a < 0.0) a += 1.0;
    vec3 col = vec3(0.0); float alpha = 0.0;
    float ring = band(r, 0.82, 0.035);
    col += bb(1.0 - a * 0.95) * ring * 1.6; alpha += ring;
    // target segment brackets
    float da = abs(a - uTarget);
    float inT = step(da, uTargetW);
    float tgt = inT * band(r, 0.82, 0.07) * (0.7 + uPulse);
    col += vec3(1.0, 0.82, 0.35) * tgt * 1.5; alpha += tgt * 0.8;
    float edge = (band(da, uTargetW, 0.006)) * step(0.72, r) * step(r, 0.93);
    col += vec3(1.0, 0.85, 0.4) * edge * 2.0; alpha += edge;
    // pointer bead
    vec2 pp = vec2(sin(uPointer * 6.2831853), cos(uPointer * 6.2831853)) * 0.82;
    float bead = smoothstep(0.07, 0.0, length(p - pp));
    float beadGlow = smoothstep(0.2, 0.0, length(p - pp)) * 0.5;
    col += vec3(1.0, 0.98, 0.9) * (bead * 2.0 + beadGlow); alpha += bead + beadGlow;
    // quench fill (blue)
    if (uFill > 0.0) {
      float arc = step(a, uFill) * band(r, 0.95, 0.04);
      float track = band(r, 0.95, 0.025) * 0.3;
      col += vec3(0.37, 0.7, 1.0) * (arc * 2.2 + track); alpha += arc + track;
    }
    gl_FragColor = vec4(col * uOpacity, clamp(alpha, 0.0, 1.0) * uOpacity);
  }`;

export class Cues {
  constructor(scene) {
    this.scene = scene;
    this.rings = [];
    this.ringMap = new Map();
    this.arrows = [];
    this.arrowMap = new Map();
    this.touched = new Set();
    this.geo = new THREE.PlaneGeometry(2, 2);
    this.arrowTex = { 1: arrowTex(1), '-1': arrowTex(-1) };

    this.gaugeMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 }, uPointer: { value: 0 }, uTarget: { value: 0.55 }, uTargetW: { value: 0.06 }, uFill: { value: 0 }, uPulse: { value: 0 },
      },
      vertexShader: ringVert, fragmentShader: gaugeFrag,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.gauge = new THREE.Mesh(this.geo, this.gaugeMat);
    this.gauge.renderOrder = 20;
    this.gauge.visible = false;
    scene.add(this.gauge);
  }

  _newRing() {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(1, 0.78, 0.3) }, uFillColor: { value: new THREE.Color(1, 0.95, 0.75) },
        uOpacity: { value: 1 }, uApproach: { value: 2 }, uFill: { value: 0 }, uScale: { value: 3.6 },
        uHit: { value: 0 }, uCore: { value: 0.6 }, uMiss: { value: 0 },
      },
      vertexShader: ringVert, fragmentShader: ringFrag,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.renderOrder = 10;
    mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, u: mat.uniforms };
  }

  begin() {
    this.touched.clear();
  }

  // get (or allocate) a ring for key
  ring(key) {
    let r = this.ringMap.get(key);
    if (!r) {
      r = this.rings.find((x) => !x.used) || (this.rings.push(this._newRing()), this.rings[this.rings.length - 1]);
      r.used = true;
      r.u.uFill.value = 0;
      r.u.uHit.value = 0;
      r.u.uMiss.value = 0;
      r.u.uCore.value = 0.6;
      r.u.uColor.value.setRGB(1, 0.78, 0.3);
      this.ringMap.set(key, r);
    }
    this.touched.add('r' + key);
    r.mesh.visible = true;
    return r;
  }

  arrow(key, dir) {
    let a = this.arrowMap.get(key);
    if (!a) {
      a = this.arrows.find((x) => !x.used);
      if (!a) {
        const m = new THREE.SpriteMaterial({ map: this.arrowTex[1], transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
        a = { s: new THREE.Sprite(m) };
        a.s.renderOrder = 11;
        this.scene.add(a.s);
        this.arrows.push(a);
      }
      a.used = true;
      a.s.material.map = this.arrowTex[dir > 0 ? 1 : '-1'];
      a.s.material.needsUpdate = true;
      this.arrowMap.set(key, a);
    }
    this.touched.add('a' + key);
    a.s.visible = true;
    return a.s;
  }

  end() {
    for (const [k, r] of this.ringMap) {
      if (!this.touched.has('r' + k)) {
        r.used = false;
        r.mesh.visible = false;
        this.ringMap.delete(k);
      }
    }
    for (const [k, a] of this.arrowMap) {
      if (!this.touched.has('a' + k)) {
        a.used = false;
        a.s.visible = false;
        this.arrowMap.delete(k);
      }
    }
  }

  clear() {
    this.begin();
    this.end();
    this.gauge.visible = false;
  }
}
