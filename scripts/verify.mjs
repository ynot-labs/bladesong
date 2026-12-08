// Headless verification: loads the built game, autoplays a full run, captures
// screenshots of every phase and reports console errors + final stats.
// usage: node scripts/verify.mjs [url] [outdir] [diff]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv[2] || 'http://localhost:4173/?auto=1';
const out = process.argv[3] || 'shots';
const diff = process.argv[4] || '1';
const mobile = process.env.MOBILE === '1';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  hasTouch: mobile,
});
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

await page.addInitScript((d) => localStorage.setItem('bs.diff', d), diff);
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/00-menu.png` });

const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }));
console.log('fps', fps);

await page.click('#startBtn');
const marks = [
  [3, 'countin'], [8, 'bellows'], [17, 'forge1'], [27, 'forge1b'], [37, 'forge2'], [44, 'forge2-charge'],
  [55, 'quench'], [58.5, 'quench-hold'], [66, 'grind'], [75, 'grind2'], [84, 'engrave'], [95, 'engrave2'],
  [106, 'reveal'], [111, 'result'],
];
const t0 = Date.now();
for (const [sec, name] of marks) {
  const wait = sec * 1000 - (Date.now() - t0);
  if (wait > 0) await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${String(Math.round(sec)).padStart(3, '0')}-${name}.png` });
  const st = await page.evaluate(() => { const g = window.__game; return g.stats ? { state: g.state, t: g.audio.visualTime().toFixed(2), p: g.stats.perfect, g: g.stats.good, m: g.stats.miss, combo: g.stats.combo } : null; });
  console.log(name, JSON.stringify(st));
}
const res = await page.evaluate(() => window.__game.result);
console.log('result', JSON.stringify(res));
console.log('errors', errors.length);
for (const e of errors.slice(0, 20)) console.log(e);
await browser.close();
