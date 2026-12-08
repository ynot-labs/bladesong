// Song structure + note chart. Everything is derived from BPM so music and
// gameplay share a single source of truth.
export const BPM = 100;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

export const SECTION_DEFS = [
  { id: 'countin', bars: 2, title: '', sub: '', station: 'furnace', shot: 'furnace', hint: '跟随鼓点 · 静心听拍' },
  {
    id: 'bellows', bars: 4, title: '序 · 起炉', sub: 'STOKE THE FIRE', station: 'furnace', shot: 'furnace',
    hint: '光环收拢时 —— <kbd>空格</kbd> / <kbd>点击</kbd> 鼓风',
  },
  {
    id: 'forge1', bars: 8, title: '第一式 · 锻打', sub: 'HAMMER', station: 'anvil', shot: 'forge1',
    hint: '光环收拢到剑身时 —— <kbd>空格</kbd> / <kbd>点击</kbd> 落锤',
  },
  {
    id: 'forge2', bars: 8, title: '第二式 · 千锤', sub: 'CHARGE & FLIP', station: 'anvil', shot: 'forge2',
    hint: '<kbd>按住</kbd> 蓄力，白环满时 <kbd>松开</kbd> 重锤 · 箭头收拢时 <kbd>←</kbd><kbd>→</kbd> 翻刃',
  },
  {
    id: 'quench', bars: 4, title: '第三式 · 淬火', sub: 'QUENCH', station: 'trough', shot: 'quench',
    hint: '指针入金色区时 <kbd>按住</kbd> 浸入 · 蓝环满时 <kbd>松开</kbd>',
  },
  {
    id: 'grind', bars: 8, title: '第四式 · 研磨', sub: 'GRIND', station: 'bench', shot: 'grind',
    hint: '磨石抵达端点时 —— 按它的方向 <kbd>←</kbd> / <kbd>→</kbd>（触屏：左右滑动）',
  },
  {
    id: 'engrave', bars: 8, title: '终式 · 铭刻', sub: 'ENGRAVE', station: 'bench', shot: 'engrave',
    hint: '符文节点收拢时 —— <kbd>空格</kbd> / <kbd>点击</kbd> 落刀',
  },
  { id: 'outro', bars: 2, title: '', sub: '', station: 'bench', shot: 'engrave', hint: '' },
];

export function computeSections() {
  let bar = 0;
  return SECTION_DEFS.map((d) => {
    const s = { ...d, startBar: bar, start: bar * BAR, end: (bar + d.bars) * BAR };
    bar += d.bars;
    return s;
  });
}

export const SONG_END = SECTION_DEFS.reduce((a, d) => a + d.bars, 0) * BAR;

export const DIFFICULTIES = [
  { id: 0, name: '学徒', en: 'Apprentice', perfect: 0.065, good: 0.13, miss: 0.19, approach: 1.35 },
  { id: 1, name: '匠人', en: 'Artisan', perfect: 0.052, good: 0.105, miss: 0.16, approach: 1.05 },
  { id: 2, name: '宗师', en: 'Master', perfect: 0.042, good: 0.088, miss: 0.14, approach: 0.85 },
];

export const CATEGORY = {
  bellows: 'tough', hammer: 'tough', charge: 'tough', flip: 'tough',
  quench: 'hard', grind: 'sharp', engrave: 'spirit',
};

export const IS_HOLD = { charge: true, quench: true };
export const IS_DIR = { flip: true, grind: true };

// rune glyphs as single-stroke polylines in [-1,1]^2 (y up)
export const RUNES = [
  [[-1, -0.8], [-1, 0.3], [-0.5, -0.2], [0, 1], [0.5, -0.2], [1, 0.3], [1, -0.8]],
  [[0, 0], [0.35, 0.1], [0.3, 0.5], [-0.2, 0.55], [-0.6, 0.1], [-0.5, -0.5], [0.1, -0.8], [0.75, -0.5], [0.9, 0.3], [0.5, 0.9]],
  [[-0.9, 0.5], [-0.5, -0.1], [0, 1], [0, -0.3], [-0.7, -1], [0, -0.3], [0.7, -1], [0, -0.3], [0.5, -0.1], [0.9, 0.5]],
  [[-0.6, 1], [0.4, 0.3], [-0.3, 0.1], [0.6, -0.6], [0, -0.5], [0.3, -1]],
];
export const RUNE_U = [0.2, 0.36, 0.52, 0.68];

export const ENGRAVE_MELODY = [
  [69, 72, 74, 77, 74, 72, 69, 72, 74, 77, 81],
  [74, 72, 69, 67, 69, 72, 74, 72, 69, 67, 65],
  [77, 74, 72, 74, 77, 79, 81, 79, 77, 74, 72],
  [74, 77, 79, 81, 79, 77, 74, 72, 69, 72, 74],
];

function polyLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}
export function samplePoly(pts, n) {
  const total = polyLength(pts);
  const out = [];
  for (let k = 0; k < n; k++) {
    const target = n === 1 ? 0 : (k / (n - 1)) * total;
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (acc + seg >= target - 1e-6 || i === pts.length - 1) {
        const f = seg > 0 ? Math.min(1, Math.max(0, (target - acc) / seg)) : 0;
        out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
        break;
      }
      acc += seg;
    }
  }
  return out;
}

export function buildChart(diff) {
  const sections = computeSections();
  const S = (id) => sections.find((s) => s.id === id);
  const notes = [];
  const at = (sec, beat) => sec.start + beat * BEAT;

  // --- bellows ---
  {
    const s = S('bellows');
    const pats = [[[0, 2]], [[0, 1, 2, 3]], [[0, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 3]]][diff];
    for (let bar = 0; bar < 3; bar++) {
      for (const b of pats[bar % pats.length]) notes.push({ type: 'bellows', t: at(s, bar * 4 + b) });
    }
    notes.push({ type: 'bellows', t: at(s, 12) });
  }

  let hk = 0;
  const sweep = () => {
    const steps = 9;
    const k = hk++ % (steps * 2);
    const f = k < steps ? k / steps : 2 - k / steps;
    return 0.14 + f * 0.72;
  };

  // --- forge1: hammer ---
  {
    const s = S('forge1');
    const pats = [
      [[0, 2], [0, 2], [0, 1, 2], [0, 2]],
      [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 2, 3]],
      [[0, 1, 2, 2.5, 3], [0, 0.5, 1, 2, 3], [0, 1, 1.5, 2, 2.5, 3], [0, 0.5, 1, 1.5, 2, 3]],
    ][diff];
    for (let bar = 0; bar < 8; bar++) {
      let pat = pats[bar % pats.length];
      if (bar === 0) pat = pat.filter((b) => b >= 2);
      if (bar === 7) pat = pat.filter((b) => b <= 2);
      for (const b of pat) notes.push({ type: 'hammer', t: at(s, bar * 4 + b), pos: sweep() });
    }
  }

  // --- forge2: hammer + charge + flip ---
  {
    const s = S('forge2');
    let dir = 1;
    for (let ph = 0; ph < 4; ph++) {
      const b0 = ph * 8;
      const A = [
        [['H', 0], ['H', 2]],
        [['H', 0], ['H', 1], ['F', 2], ['H', 3]],
        [['H', 0], ['H', 0.5], ['H', 1], ['F', 2], ['H', 2.5], ['H', 3]],
      ][diff];
      const B = [
        [['C', 0, 2], ['F', 3]],
        [['C', 0, 2], ['F', 3]],
        [['C', 0, 2], ['H', 2.5], ['F', 3], ['H', 3.5]],
      ][diff];
      const last = ph === 3;
      const evs = A.map((e) => [e[0], e[1] + b0, undefined]);
      const bEvs = last ? [['C', 0, 2]] : B;
      for (const e of bEvs) evs.push([e[0], e[1] + b0 + 4, e[2] !== undefined ? e[2] + b0 + 4 : undefined]);
      for (const [k, b, e] of evs) {
        if (k === 'H') notes.push({ type: 'hammer', t: at(s, b), pos: sweep() });
        else if (k === 'F') { notes.push({ type: 'flip', t: at(s, b), dir }); dir = -dir; }
        else if (k === 'C') notes.push({ type: 'charge', t: at(s, b), tEnd: at(s, e), pos: 0.5 });
      }
    }
  }

  // --- quench ---
  {
    const s = S('quench');
    const holds = [
      [[2, 4], [6, 8], [10, 12]],
      [[2, 4], [5, 6], [7, 8], [10, 12], [13, 14]],
      [[2, 3], [3.5, 4], [5, 6], [7, 8], [9, 10], [10.5, 11], [12, 14]],
    ][diff];
    holds.forEach(([a, b], i) => notes.push({ type: 'quench', t: at(s, a), tEnd: at(s, b), idx: i, count: holds.length }));
  }

  // --- grind ---
  {
    const s = S('grind');
    const beats = [];
    if (diff === 0) for (let b = 2; b <= 30; b += 2) beats.push(b);
    else if (diff === 1) for (let b = 2; b <= 30; b += 1) beats.push(b);
    else {
      for (let b = 2; b <= 30; b += 1) {
        beats.push(b);
        const bar = Math.floor(b / 4);
        if ((bar === 2 || bar === 3 || bar === 5 || bar === 6) && b < 30) beats.push(b + 0.5);
      }
    }
    let dir = 1;
    beats.forEach((b) => { notes.push({ type: 'grind', t: at(s, b), dir }); dir = -dir; });
  }

  // --- engrave ---
  {
    const s = S('engrave');
    const offs = [
      [0, 1, 2, 3, 4, 5],
      [0, 1, 1.5, 2, 3, 4, 4.5, 5],
      [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5],
    ][diff];
    for (let r = 0; r < 4; r++) {
      const start = 2 + r * 7;
      const pts = samplePoly(RUNES[r], offs.length);
      offs.forEach((o, i) => notes.push({
        type: 'engrave', t: at(s, start + o), rune: r, idx: i, count: offs.length,
        gx: pts[i][0], gy: pts[i][1], midi: ENGRAVE_MELODY[r][i % ENGRAVE_MELODY[r].length],
      }));
    }
  }

  notes.sort((a, b) => a.t - b.t);
  notes.forEach((n, i) => {
    n.id = i;
    n.state = 'pending';
    n.result = null;
    n.cat = CATEGORY[n.type];
  });
  return { notes, sections, end: SONG_END };
}
