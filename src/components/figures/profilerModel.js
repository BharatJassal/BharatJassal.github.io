import { rng } from '../../lib/math.js';
import { engine } from '../../content.js';

// An illustrative kernel timeline for one decoded token, before and after the two changes.
// The totals are pinned to the measurements: about 1,100 kernels per token before and 393 after,
// 53 tok/s before and 285 tok/s after, and the GPU idle for 80% of each token before.
// Where individual kernels sit inside a token is made up for the picture, and the caption says so.

export const T_BEFORE = 1000 / engine.tokPerSecBefore; // ms per token
export const T_AFTER = 1000 / engine.tokPerSec;
const BUSY_BEFORE = T_BEFORE * (1 - engine.idleBefore / 100);
export const LAYERS = 24;
export const BUSY_BEFORE_PCT = 100 - engine.idleBefore;
export const BUSY_AFTER_PCT = 100 - engine.idleAfter;

export const KIND = { SMALL: 0, GEMV: 1, HEAD: 2, NORM: 3, ROPE: 4, SILU: 5 };

// One transformer layer, in launch order. gemv/head carry a duration in microseconds;
// the rest carry a kernel count. norm, rope and silu groups become one kernel each after fusion.
// 45 kernels per layer before, 16 after.
const LAYER = [
  ['norm', 12],
  ['gemv', 6.0],
  ['gemv', 2.4],
  ['gemv', 2.4],
  ['small', 1],
  ['rope', 7],
  ['small', 2],
  ['gemv', 6.0],
  ['small', 1],
  ['norm', 12],
  ['gemv', 17.5],
  ['gemv', 17.5],
  ['silu', 2],
  ['gemv', 17.5],
  ['small', 1],
];
// Final norm, the output projection over the 151,936-token vocabulary, then sampling.
// 20 kernels before, 9 after.
const TAIL = [
  ['norm', 12],
  ['head', 450],
  ['small', 7],
];

const FUSED_US = { norm: 3.4, rope: 3.1, silu: 2.6 };
const FUSE_KIND = { norm: KIND.NORM, rope: KIND.ROPE, silu: KIND.SILU };

export function buildModel() {
  const r = rng(11);
  const k = { kind: [], dur: [], group: [], lead: [] };
  const g = { first: [], fused: [], dur: [] };
  const layerKernel = [];
  const layerGroup = [];

  const add = ([type, v]) => {
    if (type === 'gemv' || type === 'head') {
      const d = v * (0.96 + r() * 0.08);
      g.first.push(k.kind.length);
      g.fused.push(0);
      g.dur.push(d);
      k.kind.push(type === 'gemv' ? KIND.GEMV : KIND.HEAD);
      k.dur.push(d);
      k.group.push(g.first.length - 1);
      k.lead.push(1);
    } else if (type === 'small') {
      for (let i = 0; i < v; i++) {
        const d = 1.8 + r() * 1.4;
        g.first.push(k.kind.length);
        g.fused.push(0);
        g.dur.push(d);
        k.kind.push(KIND.SMALL);
        k.dur.push(d);
        k.group.push(g.first.length - 1);
        k.lead.push(1);
      }
    } else {
      const gi = g.first.length;
      g.first.push(k.kind.length);
      g.fused.push(1);
      g.dur.push(FUSED_US[type]);
      for (let i = 0; i < v; i++) {
        k.kind.push(FUSE_KIND[type]);
        k.dur.push(1.5 + r() * 0.9);
        k.group.push(gi);
        k.lead.push(i === 0 ? 1 : 0);
      }
    }
  };

  for (let L = 0; L < LAYERS; L++) {
    layerKernel.push(k.kind.length);
    layerGroup.push(g.first.length);
    LAYER.forEach(add);
  }
  layerKernel.push(k.kind.length);
  layerGroup.push(g.first.length);
  TAIL.forEach(add);

  const nK = k.kind.length; // 1,100
  const nG = g.first.length; // 393

  // Scale every duration so the GPU is busy exactly 20% of the 'before' token.
  const sumUs = k.dur.reduce((a, b) => a + b, 0);
  const scale = BUSY_BEFORE / (sumUs / 1000);
  const kDur = new Float32Array(nK);
  const gDur = new Float32Array(nG);
  for (let i = 0; i < nK; i++) kDur[i] = (k.dur[i] / 1000) * scale;
  for (let i = 0; i < nG; i++) gDur[i] = (g.dur[i] / 1000) * scale;

  // Before: every kernel waits on its own launch, so idle time sits between kernels.
  const idle = T_BEFORE - BUSY_BEFORE;
  const weights = Array.from({ length: nK }, () => 0.45 + r());
  const wSum = weights.reduce((a, b) => a + b, 0);
  const kStart = new Float32Array(nK);
  let t = 0;
  for (let i = 0; i < nK; i++) {
    t += (idle * weights[i]) / wSum;
    kStart[i] = t;
    t += kDur[i];
  }

  // After: one graph replay per token, kernels back to back. Durations and gaps are fitted so the
  // token takes exactly 1000/285 ms with the GPU idle for the measured share of it.
  const work = gDur.reduce((a, b) => a + b, 0);
  const idleAfter = (T_AFTER * engine.idleAfter) / 100;
  const gap = idleAfter / nG;
  const fit = (T_AFTER - idleAfter) / work;
  const gDurAfter = new Float32Array(nG);
  const gAfter = new Float32Array(nG);
  let ta = 0;
  for (let i = 0; i < nG; i++) {
    ta += gap;
    gAfter[i] = ta;
    gDurAfter[i] = gDur[i] * fit;
    ta += gDurAfter[i];
  }

  const gFirst = Int32Array.from(g.first);
  return {
    nK,
    nG,
    kKind: Uint8Array.from(k.kind),
    kGroup: Int32Array.from(k.group),
    kLead: Uint8Array.from(k.lead),
    kDur,
    kStart,
    gFirst,
    gFused: Uint8Array.from(g.fused),
    gDur,
    gDurAfter,
    gAfter,
    layerKernel,
    layerGroup,
  };
}
