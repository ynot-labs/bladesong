// DOM layer: menu, HUD, judgement pops, pause, results.
const $ = (id) => document.getElementById(id);

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.diff = Number(localStorage.getItem('bs.diff') ?? 1);
    this.el = {
      loading: $('loading'), menu: $('menu'), hud: $('hud'), pause: $('pause'), result: $('result'),
      stick: $('stick'), secLabel: $('secLabel'), combo: $('combo'), comboNum: $('comboNum'),
      score: $('score'), acc: $('acc'), phase: $('phase'), hint: $('hint'), judges: $('judges'), best: $('best'),
    };
    // difficulty
    const diffBtns = [...document.querySelectorAll('#diff button')];
    const setDiff = (d) => {
      this.diff = d;
      localStorage.setItem('bs.diff', d);
      diffBtns.forEach((b) => b.classList.toggle('on', Number(b.dataset.d) === d));
      this.refreshBest();
    };
    diffBtns.forEach((b) => b.addEventListener('click', () => { setDiff(Number(b.dataset.d)); this.h.click(); }));
    setDiff(this.diff);

    const tap = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
    tap('startBtn', () => this.h.start(this.diff));
    tap('howBtn', () => this.togglePanel('howPanel'));
    tap('setBtn', () => this.togglePanel('setPanel'));
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.parentElement.classList.add('hidden')));
    tap('pauseBtn', () => this.h.pause());
    tap('resumeBtn', () => this.h.resume());
    tap('restartBtn', () => this.h.restart());
    tap('quitBtn', () => this.h.quit());
    tap('againBtn', () => this.h.restart());
    tap('menuBtn', () => this.h.quit());

    // settings
    const vol = $('vol'), ofs = $('ofs');
    vol.value = localStorage.getItem('bs.vol') ?? 0.8;
    ofs.value = localStorage.getItem('bs.ofs') ?? 0;
    const upd = () => {
      $('volOut').textContent = Math.round(vol.value * 100);
      $('ofsOut').textContent = `${ofs.value} ms`;
      localStorage.setItem('bs.vol', vol.value);
      localStorage.setItem('bs.ofs', ofs.value);
      this.h.settings(Number(vol.value), Number(ofs.value) / 1000);
    };
    vol.addEventListener('input', upd);
    ofs.addEventListener('input', upd);
    upd();
  }

  togglePanel(id) {
    for (const p of ['howPanel', 'setPanel']) {
      if (p === id) $(p).classList.toggle('hidden');
      else $(p).classList.add('hidden');
    }
    this.h.click();
  }

  refreshBest() {
    const b = localStorage.getItem(`bs.best.${this.diff}`);
    this.el.best.textContent = b ? `最佳 · ${Number(b).toLocaleString()}` : '';
  }

  ready() {
    this.el.loading.classList.add('fade');
    setTimeout(() => this.el.loading.remove(), 900);
  }

  show(name) {
    for (const k of ['menu', 'hud', 'pause', 'result']) this.el[k].classList.toggle('hidden', k !== name && !(name === 'pause' && k === 'hud'));
    if (name === 'menu') this.refreshBest();
  }

  setProgress(f) {
    this.el.stick.style.width = `${Math.max(0, (1 - f) * 100)}%`;
  }

  setScore(score, acc) {
    this.el.score.textContent = score.toLocaleString();
    this.el.acc.textContent = `${(acc * 100).toFixed(2)}%`;
  }

  setCombo(c) {
    this.el.comboNum.textContent = c;
    const el = this.el.combo;
    el.classList.toggle('zero', c === 0);
    el.classList.remove('bump');
    void el.offsetWidth;
    if (c > 0) el.classList.add('bump');
    const s = 1 + Math.min(c, 60) / 60;
    el.querySelector('.flame').style.width = `${18 * s}px`;
    el.querySelector('.flame').style.height = `${24 * s}px`;
  }

  setSection(title) {
    this.el.secLabel.textContent = title || '';
  }

  phase(main, sub) {
    const p = this.el.phase;
    p.querySelector('.phase-main').textContent = main;
    p.querySelector('.phase-sub').textContent = sub || '';
    p.classList.remove('show');
    void p.offsetWidth;
    p.classList.add('show');
  }

  hint(html) {
    const h = this.el.hint;
    if (!html) {
      h.classList.remove('show');
      return;
    }
    h.innerHTML = html;
    h.classList.add('show');
  }

  judge(kind, x, y, sub = '') {
    const d = document.createElement('div');
    d.className = `judge ${kind}`;
    d.innerHTML = { perfect: '完美', good: '良', miss: '失' }[kind] + (sub ? `<small>${sub}</small>` : '');
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    this.el.judges.appendChild(d);
    setTimeout(() => d.remove(), 720);
    while (this.el.judges.children.length > 12) this.el.judges.firstChild.remove();
  }

  showResult(r) {
    $('sealText').textContent = r.gradeName;
    $('swordName').textContent = r.name;
    $('flavor').textContent = r.flavor;
    $('rScore').textContent = '0';
    $('rRecord').classList.toggle('hidden', !r.record);
    const names = [['韧', 'tough'], ['硬', 'hard'], ['锋', 'sharp'], ['灵', 'spirit']];
    $('attrs').innerHTML = names
      .map(([n, k]) => `<div class="attr"><b>${n}</b><div class="bar"><i data-w="${(r.attrs[k] * 100).toFixed(1)}"></i></div><span>${Math.round(r.attrs[k] * 100)}</span></div>`)
      .join('');
    $('stats').innerHTML = [
      ['完美', r.counts.perfect], ['良', r.counts.good], ['失', r.counts.miss], ['最大连击', r.maxCombo],
    ].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
    // restart animations
    const panel = this.el.result.querySelector('.result-panel');
    const clone = panel.cloneNode(true);
    panel.replaceWith(clone);
    clone.querySelector('#againBtn').addEventListener('click', (e) => { e.currentTarget.blur(); this.h.restart(); });
    clone.querySelector('#menuBtn').addEventListener('click', (e) => { e.currentTarget.blur(); this.h.quit(); });
    this.show('result');
    setTimeout(() => clone.querySelectorAll('.attr .bar i').forEach((i) => (i.style.width = `${i.dataset.w}%`)), 1700);
    // count-up score
    const el = clone.querySelector('#rScore');
    const t0 = performance.now() + 1300;
    const tick = (now) => {
      const f = Math.min(1, Math.max(0, (now - t0) / 1400));
      el.textContent = Math.round(r.score * (1 - Math.pow(1 - f, 3))).toLocaleString();
      if (f < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
