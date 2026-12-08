// The forge: renderer, post-processing, environment, props, lights, camera rig.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';

export const POS = {
  furnace: new THREE.Vector3(-2.4, 0, -2.9),
  trough: new THREE.Vector3(2.3, 0, 0.25),
  bench: new THREE.Vector3(2.5, 0, -2.0),
  pedestal: new THREE.Vector3(0.4, 0, -2.4),
  window: new THREE.Vector3(0.5, 2.15, -3.58),
};

export const SHOTS = {
  menu: { pos: [1.55, 1.45, 1.55], look: [-0.15, 0.92, -0.05], fov: 40 },
  furnace: { pos: [-0.75, 1.5, -0.35], look: [-2.3, 0.78, -2.3], fov: 40 },
  forge1: { pos: [0.0, 1.9, 1.38], look: [0, 0.88, -0.02], fov: 40 },
  forge2: { pos: [1.05, 1.36, 1.2], look: [-0.1, 0.92, 0], fov: 40 },
  quench: { pos: [1.35, 1.2, 1.95], look: [2.3, 0.88, 0.25], fov: 40 },
  grind: { pos: [2.5, 1.68, -0.55], look: [2.5, 0.86, -2.0], fov: 40 },
  engrave: { pos: [2.5, 1.5, -1.45], look: [2.5, 0.85, -2.0], fov: 36 },
  reveal: { pos: [0.4, 1.78, 0.75], look: [0.88, 1.72, -2.4], fov: 36 },
};

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uVignette: { value: 1.0 },
    uAberr: { value: 0.0015 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uFlash; uniform float uVignette; uniform float uAberr; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = length(c);
      vec2 off = c * uAberr * (1.0 + d * 2.0);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col = mix(col, col * vec3(1.03, 0.98, 0.94), 0.5);
      float vig = smoothstep(0.85, 0.2, d * uVignette);
      col *= mix(0.35, 1.0, vig);
      col += uFlash * vec3(1.0, 0.92, 0.75) * (1.0 - d);
      float g = hash(vUv * uRes + fract(uTime * 37.0)) - 0.5;
      col += g * 0.035;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class World {
  constructor(container) {
    this.container = container;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x070605);
    scene.fog = new THREE.FogExp2(0x080605, 0.07);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.02, 60);
    this.camPos = new THREE.Vector3(...SHOTS.menu.pos);
    this.camLook = new THREE.Vector3(...SHOTS.menu.look);
    this.camFov = SHOTS.menu.fov;
    this.target = { pos: this.camPos.clone(), look: this.camLook.clone(), fov: this.camFov };
    this.camK = 2.2;
    this.shake = 0;
    this.time = 0;

    this._envMap();
    this._lights();
    this._room();
    this._anvil();
    this._furnace();
    this._trough();
    this._bench();
    this._pedestal();
    this._props();
    this._post();

    window.addEventListener('resize', () => this.resize());
  }

  _envMap() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x030202);
    const panel = (color, intensity, pos, size) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
      );
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    panel(0xff6a1a, 6, [-4, 1, -4], [3, 2]);
    panel(0x6fa0ff, 3, [1, 3, -5], [2, 2.5]);
    panel(0xffd2a0, 1.2, [0, 6, 0], [4, 4]);
    panel(0x402010, 0.6, [5, 0.5, 2], [5, 2]);
    panel(0x101418, 1.0, [0, -2, 4], [8, 3]);
    this.envTex = pmrem.fromScene(env, 0.035).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.55;
  }

  _lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x22324a, 0x140a05, 0.35));

    this.furnaceLight = new THREE.PointLight(0xff6418, 14, 9, 1.6);
    this.furnaceLight.position.copy(POS.furnace).add(new THREE.Vector3(0, 0.75, 0.9));
    s.add(this.furnaceLight);

    this.key = new THREE.SpotLight(0xffc690, 22, 7, 0.55, 0.7, 1.6);
    this.key.position.set(0.4, 3.4, 0.9);
    this.key.target.position.set(0, 0.8, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    s.add(this.key, this.key.target);

    this.moon = new THREE.DirectionalLight(0x7aa6ff, 1.1);
    this.moon.position.set(1.6, 4.4, -5.5);
    this.moon.target.position.set(-0.2, 0, -0.8);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    const sc = this.moon.shadow.camera;
    sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 0.5; sc.far = 14;
    this.moon.shadow.bias = -0.0005;
    s.add(this.moon, this.moon.target);

    this.benchLight = new THREE.PointLight(0xffb070, 2.2, 3.5, 1.8);
    this.benchLight.position.copy(POS.bench).add(new THREE.Vector3(0.75, 1.15, -0.2));
    s.add(this.benchLight);

    this.troughLight = new THREE.PointLight(0x5fb4ff, 0, 3, 1.6);
    this.troughLight.position.copy(POS.trough).add(new THREE.Vector3(0, 0.9, 0.3));
    s.add(this.troughLight);

    this.revealSpot = new THREE.SpotLight(0xdfe8ff, 0, 7, 0.36, 0.6, 1.2);
    this.revealSpot.position.copy(POS.pedestal).add(new THREE.Vector3(0, 4.2, 0.4));
    this.revealSpot.target.position.copy(POS.pedestal).add(new THREE.Vector3(0, 1.6, 0));
    s.add(this.revealSpot, this.revealSpot.target);
  }

  _std(opts) {
    return new THREE.MeshStandardMaterial(opts);
  }

  _room() {
    const s = this.scene;
    const floorT = TX.stoneFloor();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 12),
      this._std({ map: floorT.map, roughnessMap: floorT.rough, roughness: 1, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -0.5;
    floor.receiveShadow = true;
    s.add(floor);

    const wallTex = TX.brickWall();
    const wallMat = this._std({ map: wallTex, roughness: 0.95, metalness: 0 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(10, 5.5), wallMat);
    back.position.set(0, 2.75, -3.6);
    back.receiveShadow = true;
    s.add(back);
    const sideTex = wallTex.clone();
    sideTex.repeat.set(2.5, 1.5);
    const sideMat = this._std({ map: sideTex, roughness: 0.95 });
    const left = new THREE.Mesh(new THREE.PlaneGeometry(8, 5.5), sideMat);
    left.rotation.y = Math.PI / 2;
    left.position.set(-4.6, 2.75, 0);
    left.receiveShadow = true;
    s.add(left);
    const right = left.clone();
    right.rotation.y = -Math.PI / 2;
    right.position.x = 4.6;
    s.add(right);

    const beamMat = this._std({ map: TX.wood(13, [24, 25, 9]), roughness: 0.9 });
    for (let i = -2; i <= 2; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 8), beamMat);
      b.position.set(i * 2.0, 4.2, -0.2);
      b.castShadow = true;
      s.add(b);
    }

    // window with lattice + moon glow
    const W = POS.window;
    const glowMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `varying vec2 vUv; void main(){ vec2 c=vUv-vec2(0.7,0.75); float m=smoothstep(0.16,0.0,length(c*vec2(1.0,1.15))); vec3 sky=mix(vec3(0.05,0.09,0.2), vec3(0.22,0.34,0.6), vUv.y); vec3 col = sky*1.6 + vec3(0.9,0.95,1.0)*m*2.5; gl_FragColor=vec4(col,1.0);} `,
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.5), glowMat);
    glass.position.copy(W);
    s.add(glass);
    const latMat = this._std({ color: 0x1a120c, roughness: 0.9 });
    const frame = new THREE.Group();
    const bar = (w, h, x, y) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), latMat);
      m.position.set(x, y, 0.03);
      m.castShadow = true;
      frame.add(m);
    };
    bar(1.46, 0.08, 0, 0.75); bar(1.46, 0.08, 0, -0.75); bar(0.08, 1.58, -0.69, 0); bar(0.08, 1.58, 0.69, 0);
    for (let i = -2; i <= 2; i++) bar(0.035, 1.5, i * 0.24, 0);
    for (let j = -2; j <= 2; j++) bar(1.3, 0.035, 0, j * 0.27);
    frame.position.copy(W);
    s.add(frame);

    // volumetric moon shaft
    const from = W.clone().add(new THREE.Vector3(0, 0, 0.05));
    const to = new THREE.Vector3(-0.1, 0, -0.9);
    const len = from.distanceTo(to);
    const shaftGeo = new THREE.CylinderGeometry(0.62, 1.15, len, 4, 1, true);
    shaftGeo.rotateY(Math.PI / 4);
    shaftGeo.translate(0, -len / 2, 0);
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uStrength: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `uniform float uTime; uniform float uStrength; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float f=pow(abs(dot(vN,vV)),2.0); float along=smoothstep(0.0,0.25,vUv.y)*smoothstep(1.0,0.6,vUv.y); float flick=0.85+0.15*sin(uTime*0.7+vUv.x*20.0);
        gl_FragColor=vec4(vec3(0.35,0.5,0.9)*f*along*0.05*flick*uStrength,1.0);} `,
    });
    const shaft = new THREE.Mesh(shaftGeo, this.shaftMat);
    shaft.position.copy(from);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    s.add(shaft);
  }

  _anvil() {
    const shape = new THREE.Shape();
    shape.moveTo(-0.24, 0);
    shape.lineTo(0.24, 0);
    shape.lineTo(0.2, 0.04);
    shape.quadraticCurveTo(0.1, 0.07, 0.09, 0.15);
    shape.quadraticCurveTo(0.12, 0.24, 0.2, 0.25);
    shape.quadraticCurveTo(0.34, 0.27, 0.47, 0.315);
    shape.quadraticCurveTo(0.34, 0.335, 0.2, 0.335);
    shape.lineTo(-0.26, 0.335);
    shape.lineTo(-0.27, 0.27);
    shape.quadraticCurveTo(-0.14, 0.24, -0.1, 0.15);
    shape.quadraticCurveTo(-0.11, 0.07, -0.2, 0.04);
    shape.lineTo(-0.24, 0);
    const depth = 0.15;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 18 });
    geo.translate(0, 0, -depth / 2);
    const S = 1.3;
    geo.scale(S, S, S);
    const mat = this._std({ color: 0x2b2f34, metalness: 0.85, roughness: 0.42, roughnessMap: TX.noiseRough(4, 90, 200) });
    const anvil = new THREE.Mesh(geo, mat);
    const stumpH = 0.44;
    anvil.position.set(0.08, stumpH, 0);
    anvil.castShadow = anvil.receiveShadow = true;
    this.scene.add(anvil);
    this.anvilTop = stumpH + 0.335 * S + 0.012 * S;

    const woodT = TX.wood(8, [26, 28, 13]);
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, stumpH, 28), this._std({ map: woodT, roughness: 0.95 }));
    stump.position.y = stumpH / 2;
    stump.castShadow = stump.receiveShadow = true;
    this.scene.add(stump);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.012, 8, 40), this._std({ color: 0x1b1d20, metalness: 0.9, roughness: 0.5 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.36;
    this.scene.add(band);
    const band2 = band.clone();
    band2.position.y = 0.08;
    band2.scale.setScalar(1.12);
    this.scene.add(band2);

    // hammer: yaw rig -> pitch group (origin at striking face)
    this.hammerRig = new THREE.Group();
    const hammer = (this.hammer = new THREE.Group());
    const headMat = (this.hammerHeadMat = this._std({ color: 0x3a3e44, metalness: 0.9, roughness: 0.38, emissive: 0xff5a10, emissiveIntensity: 0 }));
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.17, 0.075, 3, 0.012), headMat);
    head.position.y = 0.085;
    head.castShadow = true;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, 0.5, 12),
      this._std({ map: TX.wood(17, [30, 35, 22]), roughness: 0.75 })
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0.11, 0.27);
    handle.castShadow = true;
    hammer.add(head, handle);
    this.hammerRig.add(hammer);
    this.scene.add(this.hammerRig);
  }

  _furnace() {
    const F = POS.furnace;
    const brick = this._std({ map: TX.furnaceBrick(), roughness: 0.95 });
    const g = new THREE.Group();
    g.position.copy(F);
    const W = 1.5, H = 1.25, D = 1.3;
    const blk = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brick);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    const ow = 0.6, oy0 = 0.5, oh = 0.42;
    blk(W, oy0, D, 0, oy0 / 2, 0);
    blk(W, H - oy0 - oh, D, 0, oy0 + oh + (H - oy0 - oh) / 2, 0);
    blk((W - ow) / 2, oh, D, -(ow + (W - ow) / 2) / 2, oy0 + oh / 2, 0);
    blk((W - ow) / 2, oh, D, (ow + (W - ow) / 2) / 2, oy0 + oh / 2, 0);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, D * 0.9), this._std({ color: 0x050302, emissive: 0x4a1203, emissiveIntensity: 1, side: THREE.BackSide }));
    inner.position.set(0, oy0 + oh / 2, -D * 0.05);
    g.add(inner);
    const coalMat = (this.coalMat = this._std({ color: 0x0a0605, emissive: 0xff4a10, emissiveIntensity: 1.3, roughness: 0.9 }));
    const coalGeo = new THREE.DodecahedronGeometry(0.05, 0);
    for (let i = 0; i < 26; i++) {
      const c = new THREE.Mesh(coalGeo, coalMat);
      c.position.set((Math.random() - 0.5) * ow * 0.9, oy0 + 0.03 + Math.random() * 0.06, (Math.random() - 0.3) * D * 0.7);
      c.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      c.scale.setScalar(0.6 + Math.random() * 0.8);
      g.add(c);
    }
    this.fireMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uTime; uniform float uBoost; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=0.5; } return v; }
        void main(){
          vec2 uv=vUv;
          float f=fbm(vec2(uv.x*4.0, uv.y*3.0 - uTime*2.2));
          float shape = (1.0-uv.y) * (1.0 + uBoost*0.8) - 0.15 + (f-0.5)*1.1;
          shape *= smoothstep(0.0,0.12,uv.x)*smoothstep(1.0,0.88,uv.x);
          float v = clamp(shape*1.6,0.0,1.0);
          vec3 col = mix(vec3(0.5,0.05,0.0), vec3(1.0,0.35,0.05), smoothstep(0.1,0.5,v));
          col = mix(col, vec3(1.0,0.8,0.4), smoothstep(0.55,0.95,v));
          gl_FragColor = vec4(col * v * (0.9 + uBoost*1.1), 1.0);
        }`,
    });
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(ow * 0.96, oh * 0.95), this.fireMat);
    fire.position.set(0, oy0 + oh * 0.48, D / 2 - 0.12);
    g.add(fire);
    const fire2 = fire.clone();
    fire2.position.z = D / 2 - 0.35;
    fire2.scale.set(0.9, 0.9, 1);
    g.add(fire2);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.05, 0.8, 4, 1), this._std({ color: 0x15100d, roughness: 0.8, metalness: 0.3 }));
    hood.rotation.y = Math.PI / 4;
    hood.position.set(0, H + 0.4, 0);
    hood.castShadow = true;
    g.add(hood);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3, 0.45), brick);
    chim.position.set(0, H + 0.8 + 1.5, 0);
    g.add(chim);
    this.scene.add(g);
    this.furnaceMouth = F.clone().add(new THREE.Vector3(0, oy0 + oh * 0.5, D / 2 + 0.02));

    // bellows
    const b = (this.bellows = new THREE.Group());
    const boardMat = this._std({ map: TX.wood(22, [26, 30, 18]), roughness: 0.85 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.4), boardMat);
    const bot = top.clone();
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 12), this._std({ color: 0x3a2216, roughness: 0.75 }));
    bag.scale.set(1.05, 0.35, 0.75);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.35, 10), this._std({ color: 0x2a2620, metalness: 0.8, roughness: 0.4 }));
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.x = 0.42;
    b.add(top, bot, bag, nozzle);
    this.bellowsParts = { top, bot, bag };
    b.position.copy(F).add(new THREE.Vector3(-1.15, 0.62, 0.85));
    b.rotation.y = -0.4;
    b.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(b);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.35), boardMat);
    stand.position.copy(b.position).setY(0.25);
    stand.rotation.y = -0.4;
    this.scene.add(stand);
    this.setBellows(0);
  }

  setBellows(k) {
    const { top, bot, bag } = this.bellowsParts;
    const open = 0.09 + (1 - k) * 0.07;
    top.position.y = open;
    bot.position.y = -open;
    bag.scale.y = 0.35 * (open / 0.16) + 0.02;
  }

  _trough() {
    const T = POS.trough;
    const g = new THREE.Group();
    g.position.copy(T);
    const woodM = this._std({ map: TX.wood(31, [24, 26, 12]), roughness: 0.9 });
    const L = 1.7, Wd = 0.56, H = 0.62, th = 0.05;
    const box = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodM);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    box(L, th, Wd, 0, th / 2 + 0.05, 0);
    box(L, H, th, 0, H / 2, Wd / 2 - th / 2);
    box(L, H, th, 0, H / 2, -Wd / 2 + th / 2);
    box(th, H, Wd, L / 2 - th / 2, H / 2, 0);
    box(th, H, Wd, -L / 2 + th / 2, H / 2, 0);
    const bandM = this._std({ color: 0x1a1b1d, metalness: 0.85, roughness: 0.5 });
    for (const x of [-0.55, 0.55]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, H + 0.01, Wd + 0.012), bandM);
      band.position.set(x, H / 2, 0);
      g.add(band);
    }
    this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1a26, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.92, envMapIntensity: 1.4, emissive: 0x2a7ad0, emissiveIntensity: 0 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(L - th * 2, Wd - th * 2, 1, 1), this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = H - 0.06;
    g.add(water);
    this.waterY = T.y + H - 0.06;
    this.scene.add(g);
  }

  _bench() {
    const B = POS.bench;
    const g = new THREE.Group();
    g.position.copy(B);
    const woodM = this._std({ map: TX.wood(41, [28, 30, 17]), roughness: 0.85 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.72), woodM);
    top.position.y = 0.78;
    top.castShadow = top.receiveShadow = true;
    g.add(top);
    for (const [x, z] of [[-0.9, -0.3], [0.9, -0.3], [-0.9, 0.3], [0.9, 0.3]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), woodM);
      l.position.set(x, 0.39, z);
      l.castShadow = true;
      g.add(l);
    }
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.01, 0.26), this._std({ color: 0x2a1512, roughness: 1 }));
    cloth.position.set(0, 0.825, 0);
    cloth.receiveShadow = true;
    g.add(cloth);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 14), this._std({ color: 0xd9c9a5, roughness: 0.6, emissive: 0x2a1505 }));
    candle.position.set(0.75, 0.9, -0.22);
    g.add(candle);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.softDot('rgba(255,220,150,1)', 'rgba(255,120,30,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.scale.set(0.06, 0.11, 1);
    flame.position.set(0.75, 1.02, -0.22);
    g.add(flame);
    this.candleFlame = flame;
    const stoneM = this._std({ color: 0x4b5258, roughness: 0.9 });
    const ws = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.05, 0.08, 2, 0.01), stoneM);
    ws.position.set(-0.75, 0.845, -0.25);
    g.add(ws);
    this.benchTop = B.y + 0.83;
    this.scene.add(g);

    this.whetstone = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.045, 0.16, 2, 0.01), this._std({ color: 0x5a636b, roughness: 0.85 }));
    this.whetstone.castShadow = true;
    this.whetstone.visible = false;
    this.scene.add(this.whetstone);
  }

  _pedestal() {
    const P = POS.pedestal;
    const g = new THREE.Group();
    g.position.copy(P);
    const stone = this._std({ color: 0x24272b, roughness: 0.85, roughnessMap: TX.noiseRough(12, 150, 240) });
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.14, 0.62, 2, 0.02), stone);
    base.position.y = 0.07;
    const col = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.62, 0.42, 2, 0.02), stone);
    col.position.y = 0.45;
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.1, 0.56, 2, 0.02), stone);
    cap.position.y = 0.8;
    for (const m of [base, col, cap]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    this.scene.add(g);
  }

  _props() {
    const s = this.scene;
    const woodM = this._std({ map: TX.wood(51, [25, 25, 14]), roughness: 0.9 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.8, 20), woodM);
    barrel.position.set(3.7, 0.4, -2.9);
    barrel.castShadow = barrel.receiveShadow = true;
    s.add(barrel);
    const b2 = barrel.clone();
    b2.position.set(4.0, 0.4, -2.2);
    s.add(b2);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), woodM);
    crate.position.set(-3.9, 0.25, 0.6);
    crate.rotation.y = 0.3;
    crate.castShadow = crate.receiveShadow = true;
    s.add(crate);
    const c2 = crate.clone();
    c2.scale.setScalar(0.7);
    c2.position.set(-3.85, 0.68, 0.55);
    c2.rotation.y = 0.9;
    s.add(c2);
    const ironM = this._std({ color: 0x1d2024, metalness: 0.85, roughness: 0.5 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.06), woodM);
    rail.position.set(-0.9, 2.3, -3.54);
    s.add(rail);
    for (let i = 0; i < 7; i++) {
      const len = 0.5 + ((i * 37) % 5) * 0.08;
      const tool = new THREE.Mesh(new THREE.BoxGeometry(0.03, len, 0.02), ironM);
      tool.position.set(-1.7 + i * 0.27, 2.3 - len / 2, -3.5);
      tool.rotation.z = ((i % 3) - 1) * 0.05;
      tool.castShadow = true;
      s.add(tool);
      if (i % 2 === 0) {
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.04), ironM);
        hd.position.set(tool.position.x, 2.3 - len, -3.5);
        s.add(hd);
      }
    }
    const bladeM = this._std({ color: 0x8a9096, metalness: 1, roughness: 0.3 });
    for (let i = 0; i < 4; i++) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.0, 0.008), bladeM);
      sw.position.set(4.5, 1.25, -1.2 + i * 0.22);
      sw.rotation.z = 0.04;
      s.add(sw);
    }
  }

  _post() {
    const r = this.renderer;
    const comp = (this.composer = new EffectComposer(r));
    comp.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.45, 0.9);
    comp.addPass(this.bloom);
    comp.addPass(new OutputPass());
    this.final = new ShaderPass(FinalShader);
    comp.addPass(this.final);
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.final.uniforms.uRes.value.set(w, h);
    this.portrait = w / h < 1;
  }

  setShot(name, k = 2.2) {
    const s = SHOTS[name];
    this.shotName = name;
    this.target.pos.set(...s.pos);
    this.target.look.set(...s.look);
    this.target.fov = s.fov;
    this.camK = k;
  }

  addShake(a) {
    this.shake = Math.min(0.06, this.shake + a);
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const k = 1 - Math.exp(-this.camK * dt);
    this.camPos.lerp(this.target.pos, k);
    this.camLook.lerp(this.target.look, k);
    this.camFov += (this.target.fov - this.camFov) * k;
    const fovAdj = this.portrait ? this.camFov * 1.5 : this.camFov;
    if (Math.abs(this.camera.fov - fovAdj) > 0.01) {
      this.camera.fov = fovAdj;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.camPos);
    this.camera.position.x += Math.sin(t * 0.6) * 0.01;
    this.camera.position.y += Math.sin(t * 0.83) * 0.007;
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-14 * dt);
      if (this.shake < 0.0005) this.shake = 0;
    }
    this.camera.lookAt(this.camLook);

    this.fireMat.uniforms.uTime.value = t;
    const boost = this.fireMat.uniforms.uBoost.value;
    this.fireMat.uniforms.uBoost.value = Math.max(0, boost - dt * 1.5);
    const fl = 0.85 + Math.sin(t * 13) * 0.05 + Math.sin(t * 7.3) * 0.07 + Math.random() * 0.05;
    this.furnaceLight.intensity = 14 * fl * (1 + boost * 1.4);
    this.coalMat.emissiveIntensity = 1.2 + Math.sin(t * 2.1) * 0.3 + boost * 1.2;
    this.shaftMat.uniforms.uTime.value = t;
    this.candleFlame.scale.y = 0.11 + Math.sin(t * 17) * 0.008;
    this.benchLight.intensity = 2.2 * (0.92 + Math.sin(t * 15) * 0.04 + Math.random() * 0.04);
    this.troughLight.intensity *= Math.exp(-3 * dt);
    this.waterMat.emissiveIntensity = this.troughLight.intensity * 0.05;

    this.final.uniforms.uTime.value = t;
    this.final.uniforms.uFlash.value *= Math.exp(-9 * dt);
  }

  flash(a) {
    this.final.uniforms.uFlash.value = Math.min(0.5, this.final.uniforms.uFlash.value + a);
  }

  render() {
    this.composer.render();
  }
}
