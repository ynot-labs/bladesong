// Procedural score in D minor pentatonic, synchronized to the chart sections.
import { BEAT, BAR, computeSections } from './chart.js';

// i - VI - III - VII  (Dm, Bb, F, C)
const CHORDS = [
  { root: 38, pad: [62, 65, 69], arp: [62, 65, 69, 74, 77, 74, 69, 65] },
  { root: 34, pad: [58, 62, 65], arp: [58, 62, 65, 70, 74, 70, 65, 62] },
  { root: 41, pad: [60, 65, 69], arp: [65, 69, 72, 77, 81, 77, 72, 69] },
  { root: 36, pad: [60, 64, 67], arp: [60, 64, 67, 72, 76, 72, 67, 64] },
];
const RIFF = [74, 72, 69, 72, 74, 77, 74, 72, 69, 67, 69, 72, 69, 67, 65, 62];

export function buildMusic() {
  const ev = [];
  const E = (t, i, ...a) => ev.push({ t, i, a });
  const secs = computeSections();

  for (const s of secs) {
    for (let bar = 0; bar < s.bars; bar++) {
      const gbar = s.startBar + bar;
      const t0 = gbar * BAR;
      const ch = CHORDS[gbar % 4];
      const b = (x) => t0 + x * BEAT;
      const lastBar = bar === s.bars - 1;

      switch (s.id) {
        case 'countin': {
          if (bar === 0) E(t0, 'pad', [50, 57, 62], BAR * 2, 0.5, 0.6);
          for (let k = 0; k < 4; k++) E(b(k), 'wood', k === 0 ? 0.7 : 0.4, k === 0);
          break;
        }
        case 'bellows': {
          E(t0, 'pad', ch.pad, BAR, 0.6, 0.8);
          E(b(0), 'taiko', 0.85, 0.9);
          E(b(2.5), 'taiko', 0.35, 1.1);
          E(b(0), 'bass', ch.root, BEAT * 2, 0.5);
          for (let k = 0; k < 8; k++) E(b(k * 0.5), 'shaker', k % 2 ? 0.15 : 0.25);
          break;
        }
        case 'forge1':
        case 'forge2': {
          const two = s.id === 'forge2';
          E(t0, 'pad', ch.pad, BAR, two ? 0.7 : 0.55, two ? 1.2 : 0.9);
          E(b(0), 'kick', 1);
          E(b(2), 'kick', 0.9);
          E(b(0), 'taiko', 0.6, 0.85);
          E(b(1.5), 'taiko', 0.4, 1.0);
          E(b(3), 'taiko', 0.45, 0.95);
          E(b(1), 'rim', 0.4);
          E(b(3), 'rim', 0.45);
          for (let k = 0; k < 8; k++) E(b(k * 0.5), 'shaker', k % 2 ? 0.18 : 0.3);
          const bp = [[0, 0], [0.5, 0], [1.5, 12], [2, 0], [2.5, 0], [3.5, 12]];
          for (const [x, o] of bp) E(b(x), 'bass', ch.root + o, BEAT * 0.45, 0.55);
          if (two) {
            for (let k = 0; k < 8; k++) E(b(k * 0.5), 'pluck', ch.arp[k], k % 2 ? 0.28 : 0.4);
            E(b(2), 'rim', 0.5);
          }
          if (two && lastBar) E(b(2), 'riser', BEAT * 2, 0.8);
          break;
        }
        case 'quench': {
          if (bar === 0) E(t0, 'gong', 1, 73.4);
          E(t0, 'pad', ch.pad.concat([ch.pad[0] + 12]), BAR, 0.9, 1.8);
          E(b(0), 'taiko', 1, 0.8);
          E(b(2), 'taiko', 0.85, 0.85);
          E(b(3.5), 'taiko', 0.6, 1.0);
          for (let k = 0; k < 4; k++) E(b(k), 'kick', k === 0 ? 1 : 0.7);
          E(b(0), 'bass', ch.root, BAR * 0.95, 0.6);
          for (let k = 0; k < 4; k++) E(b(k), 'pluck', ch.arp[(k * 2) % 8] + 12, 0.35);
          if (lastBar) E(b(2), 'riser', BEAT * 2, 0.5);
          break;
        }
        case 'grind': {
          E(t0, 'pad', ch.pad, BAR, 0.45, 1);
          E(b(0), 'kick', 0.9);
          E(b(2.5), 'kick', 0.7);
          E(b(1), 'rim', 0.4);
          E(b(3), 'rim', 0.4);
          for (let k = 0; k < 16; k++) E(b(k * 0.25), 'shaker', k % 4 === 0 ? 0.22 : 0.1);
          for (const [x, o] of [[0, 0], [0.75, 0], [1.5, 7], [2.5, 0], [3.25, 12]]) E(b(x), 'bass', ch.root + o, BEAT * 0.4, 0.5);
          const off = (gbar % 2) * 8;
          for (let k = 0; k < 8; k++) if (k !== 3 && k !== 7) E(b(k * 0.5), 'pluck', RIFF[off + k], 0.3);
          break;
        }
        case 'engrave': {
          E(t0, 'pad', ch.pad.concat([ch.pad[1] + 12]), BAR, 0.65, 1.5);
          E(b(0), 'kick', 0.6);
          E(b(0), 'bass', ch.root, BAR * 0.9, 0.35);
          E(b(2), 'taiko', 0.3, 1.1);
          for (let k = 0; k < 4; k++) E(b(k + 0.5), 'shaker', 0.1);
          break;
        }
        case 'outro': {
          if (bar === 0) {
            E(b(0), 'taiko', 1, 0.75);
            E(b(0), 'kick', 1);
            E(b(0), 'pad', [50, 57, 62, 65, 69], BAR * 2.5, 0.8, 1.2);
            E(b(0), 'bass', 38, BAR * 1.5, 0.5);
            [62, 65, 69, 74, 77].forEach((m, k) => E(b(k * 0.5), 'pluck', m, 0.4));
          }
          break;
        }
      }
    }
  }
  return ev;
}
