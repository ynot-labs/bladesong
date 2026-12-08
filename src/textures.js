// Procedural canvas textures (no external assets).
import * as THREE from 'three';

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(ctx, w, h, n, r, alpha, rnd, colors) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    ctx.globalAlpha = alpha * rnd();
    const s = r * (0.3 + rnd());
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

export function stoneFloor() {
  const [c, ctx] = canvas(1024, 1024);
  const rnd = rand(7);
  ctx.fillStyle = '#16120f';
  ctx.fillRect(0, 0, 1024, 1024);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 120;
    const y = (r * 1024) / rows;
    const h = 1024 / rows;
    while (x < 1024) {
      const w = 140 + rnd() * 140;
      const l = 14 + rnd() * 10;
      ctx.fillStyle = `hsl(${25 + rnd() * 10}, ${8 + rnd() * 6}%, ${l}%)`;
      ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      x += w;
    }
  }
  speckle(ctx, 1024, 1024, 9000, 3, 0.35, rnd, ['#000', '#2b241e', '#3a3029']);
  const rough = document.createElement('canvas');
  rough.width = rough.height = 1024;
  const rc = rough.getContext('2d');
  rc.drawImage(c, 0, 0);
  rc.globalCompositeOperation = 'difference';
  rc.fillStyle = '#c8c8c8';
  rc.fillRect(0, 0, 1024, 1024);
  return { map: toTex(c, [3, 3]), rough: toTex(rough, [3, 3], false) };
}

export function brickWall() {
  const [c, ctx] = canvas(1024, 1024);
  const rnd = rand(11);
  ctx.fillStyle = '#0e0b09';
  ctx.fillRect(0, 0, 1024, 1024);
  const bh = 64;
  for (let y = 0; y < 1024; y += bh) {
    const off = (y / bh) % 2 ? 64 : 0;
    for (let x = -off; x < 1024; x += 128) {
      const l = 9 + rnd() * 9;
      ctx.fillStyle = `hsl(${12 + rnd() * 16}, ${18 + rnd() * 14}%, ${l}%)`;
      ctx.fillRect(x + 3, y + 3, 122, bh - 6);
    }
  }
  speckle(ctx, 1024, 1024, 7000, 3, 0.4, rnd, ['#000', '#2a1e17']);
  const g = ctx.createLinearGradient(0, 0, 0, 1024);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.2)');
  g.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  return toTex(c, [3, 1.5]);
}

export function furnaceBrick() {
  const [c, ctx] = canvas(512, 512);
  const rnd = rand(5);
  ctx.fillStyle = '#120c09';
  ctx.fillRect(0, 0, 512, 512);
  const bh = 42;
  for (let y = 0; y < 512; y += bh) {
    const off = (y / bh) % 2 ? 48 : 0;
    for (let x = -off; x < 512; x += 96) {
      ctx.fillStyle = `hsl(${10 + rnd() * 12}, ${25 + rnd() * 15}%, ${12 + rnd() * 10}%)`;
      ctx.fillRect(x + 3, y + 3, 90, bh - 6);
    }
  }
  speckle(ctx, 512, 512, 4000, 3, 0.5, rnd, ['#000', '#3a2318']);
  return toTex(c, [1.5, 1.5]);
}

export function wood(seed = 3, base = [28, 30, 16]) {
  const [c, ctx] = canvas(512, 512);
  const rnd = rand(seed);
  ctx.fillStyle = `hsl(${base[0]}, ${base[1]}%, ${base[2]}%)`;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const x = rnd() * 512;
    ctx.strokeStyle = `hsla(${base[0] - 4}, ${base[1]}%, ${base[2] - 6 + rnd() * 10}%, ${0.25 + rnd() * 0.4})`;
    ctx.lineWidth = 1 + rnd() * 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) ctx.lineTo(x + Math.sin(y * 0.02 + i) * 4 + (rnd() - 0.5) * 3, y);
    ctx.stroke();
  }
  speckle(ctx, 512, 512, 1500, 2, 0.3, rnd, ['#000']);
  return toTex(c);
}

export function noiseRough(seed = 9, lo = 120, hi = 220) {
  const [c, ctx] = canvas(256, 256);
  const rnd = rand(seed);
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const v = lo + rnd() * (hi - lo);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.filter = 'blur(1.5px)';
  ctx.drawImage(c, 0, 0);
  return toTex(c, [2, 2], false);
}

export function softDot(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function smokeTex() {
  const [c, ctx] = canvas(128, 128);
  const rnd = rand(21);
  for (let i = 0; i < 26; i++) {
    const x = 64 + (rnd() - 0.5) * 50;
    const y = 64 + (rnd() - 0.5) * 50;
    const r = 18 + rnd() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function arrowTex(dir) {
  const [c, ctx] = canvas(256, 256);
  ctx.translate(128, 128);
  if (dir < 0) ctx.scale(-1, 1);
  ctx.shadowColor = 'rgba(255,190,80,1)';
  ctx.shadowBlur = 24;
  ctx.strokeStyle = '#ffe7b0';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.lineTo(60, 0);
  ctx.moveTo(20, -42);
  ctx.lineTo(66, 0);
  ctx.lineTo(20, 42);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function cordTex() {
  const [c, ctx] = canvas(256, 64);
  ctx.fillStyle = '#120d0b';
  ctx.fillRect(0, 0, 256, 64);
  for (let x = -64; x < 256; x += 16) {
    ctx.strokeStyle = '#2a1a14';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 64);
    ctx.stroke();
    ctx.strokeStyle = '#3b2519';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 32, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  return toTex(c, [1, 1]);
}
