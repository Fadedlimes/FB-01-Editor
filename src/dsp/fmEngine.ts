import type { FB01Voice } from '../midi/fb01Model';
import { ALGORITHM_TOPOLOGIES } from '../midi/fb01Model';

const MUL_TABLE = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const DT2_TABLE = [1.0, 1.41, 1.57, 1.73];
const FB_SCALE = [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1.0];

export interface RenderOptions {
  sampleCount?: number;
  cycles?: number;
  evalTimeSec?: number;
  frequency?: number;
  sampleRate?: number;
}

function mulToRatio(mul: number): number {
  return MUL_TABLE[Math.max(0, Math.min(15, mul))];
}

function tlToAmp(tl: number, adj: number): number {
  const db = -tl * 0.75 + adj * 0.5;
  return Math.pow(10, db / 20);
}

function klsFactor(op: any, noteFreq: number): number {
  const depth = op.klsDepth / 15;
  const type = op.klsType;
  const x = noteFreq / 440 - 1;
  let f = 1;
  if (type === 0) f = 1 - depth * 0.5 * x;
  else if (type === 1) f = 1 + depth * 0.5 * x;
  else if (type === 2) f = Math.pow(1 - depth * 0.3 * x, 2);
  else f = Math.pow(1 + depth * 0.3 * x, 2);
  return Math.max(0.1, Math.min(2, f));
}

function envAmp(op: any, t: number, gateDur: number): number {
  const ar = op.ar, d1r = op.d1r, sl = op.sl, d2r = op.d2r, rr = op.rr;
  const arTime = (32 - ar) / 32 * 0.5 + 0.001;
  const d1Time = (32 - d1r) / 32 * 1.0 + 0.001;
  const d2Time = (32 - d2r) / 32 * 2.0 + 0.1;
  const rrTime = (16 - rr) / 16 * 1.0 + 0.001;
  const sustainLevel = 1 - sl / 15;
  if (t < 0) return 0;
  if (t < gateDur) {
    if (t < arTime) return t / arTime;
    const t2 = t - arTime;
    if (t2 < d1Time) return 1 - (1 - sustainLevel) * (t2 / d1Time);
    const t3 = t2 - d1Time;
    return Math.max(0, sustainLevel * Math.exp(-t3 / d2Time));
  }
  // release: compute amp at gate
  let ampAtGate = 0;
  if (gateDur < arTime) ampAtGate = gateDur / arTime;
  else {
    const t2g = gateDur - arTime;
    if (t2g < d1Time) ampAtGate = 1 - (1 - sustainLevel) * (t2g / d1Time);
    else {
      const t3g = t2g - d1Time;
      ampAtGate = Math.max(0, sustainLevel * Math.exp(-t3g / d2Time));
    }
  }
  const relT = t - gateDur;
  return ampAtGate * Math.exp(-relT / rrTime);
}

export function computeOperatorEnvelope(op: any, t: number, gateDuration: number): { amplitude: number; db: number } {
  const a = envAmp(op, t, gateDuration);
  const db = a > 0 ? 20 * Math.log10(a) : -120;
  return { amplitude: a, db };
}

export function renderPhaseLockedPreview(voice: FB01Voice, options: RenderOptions = {}) {
  const N = options.sampleCount ?? 512;
  const cycles = options.cycles ?? 2;
  const evalTime = options.evalTimeSec ?? 0.1;
  const noteFreq = options.frequency ?? 440;
  const topo = ALGORITHM_TOPOLOGIES[voice.algorithm + 1] ?? ALGORITHM_TOPOLOGIES[1];
  const carriers = topo.carriers;
  const connections = topo.connections;
  const fbOp = topo.feedbackOp;

  const envAmps = voice.operators.map((op) => envAmp(op, evalTime, 1.0));
  const levels = voice.operators.map((op, i) => {
    if (!voice.opEnable[i]) return 0;
    return tlToAmp(op.tl, op.adjust) * klsFactor(op, noteFreq) * (op.am ? 1 : 1);
  });

  const ratios = voice.operators.map((op) => mulToRatio(op.mul) * DT2_TABLE[op.dt2] * Math.pow(2, (op.fine - 3.5) / 120));

  const summed = new Float32Array(N);
  const opOutputs = [0, 1, 2, 3].map(() => new Float32Array(N));
  const carrierWaves = carriers.map(() => new Float32Array(N));

  let phase = 0;
  const phaseInc = (Math.PI * 2 * cycles) / N;
  let fbPrev1 = 0, fbPrev2 = 0;

  for (let i = 0; i < N; i++) {
    const modInput = [0, 0, 0, 0];
    // feedback for OP4
    if (voice.opEnable[fbOp]) {
      modInput[fbOp] += (fbPrev1 + fbPrev2) * 0.5 * FB_SCALE[voice.feedback];
    }
    const opOut = [0, 0, 0, 0];
    // process from highest op to lowest
    for (let op = 3; op >= 0; op--) {
      if (!voice.opEnable[op]) { opOut[op] = 0; continue; }
      // feed connections where mod==op already added? We'll add when computing modulator. Instead accumulate modInput from higher ops already processed.
      const phaseMod = phase * ratios[op] + modInput[op] * 5.0;
      const val = Math.sin(phaseMod) * envAmps[op] * levels[op];
      opOut[op] = val;
      // feed carriers
      for (const c of connections) {
        if (c.mod === op) modInput[c.car] += val;
      }
    }
    // Wait: modInput for lower ops should include contributions from higher ops processed earlier. But in loop above, when processing op=3, we add to modInput[car] for connections mod=3 (car could be 2,1,0). Then op=2 processed uses updated modInput[2]. Good. But connections with mod=3 and car=2 added before op=2. Good. However, we also need modInput for op itself from even higher? Already accumulated. Good.

    // update feedback history for fbOp
    fbPrev2 = fbPrev1;
    fbPrev1 = opOut[fbOp];

    // summed carriers (normalized)
    let s = 0;
    for (const c of carriers) {
      const v = opOut[c];
      s += v;
      carrierWaves[carriers.indexOf(c)][i] = v;
    }
    const norm = carriers.length > 0 ? s / carriers.length : s;
    summed[i] = Math.max(-1, Math.min(1, norm));
    for (let k = 0; k < 4; k++) opOutputs[k][i] = opOut[k];

    phase += phaseInc;
  }
  return { summed, carrierWaves, opOutputs };
}

export function renderTimePreview(voice: FB01Voice, options: { sampleRate?: number; duration?: number; gateDuration?: number } = {}) {
  const sr = options.sampleRate ?? 22050;
  const dur = options.duration ?? 2.0;
  const gate = options.gateDuration ?? 1.0;
  const N = Math.floor(sr * dur);
  const topo = ALGORITHM_TOPOLOGIES[voice.algorithm + 1] ?? ALGORITHM_TOPOLOGIES[1];
  const carriers = topo.carriers;
  const connections = topo.connections;
  const fbOp = topo.feedbackOp;

  const envAmpsPerOp = voice.operators.map(() => new Float32Array(N));
  const raw = new Float32Array(N);

  const levels = voice.operators.map((op, i) => voice.opEnable[i] ? tlToAmp(op.tl, op.adjust) : 0);
  const ratios = voice.operators.map((op) => mulToRatio(op.mul) * DT2_TABLE[op.dt2] * Math.pow(2, (op.fine - 3.5) / 120));

  let phase = 0;
  const phaseInc = (2 * Math.PI * 440) / sr;
  let fbPrev1 = 0, fbPrev2 = 0;

  for (let i = 0; i < N; i++) {
    const t = i / sr;
    const envs = voice.operators.map((op) => envAmp(op, t, gate));
    for (let k = 0; k < 4; k++) envAmpsPerOp[k][i] = envs[k];

    const modInput = [0, 0, 0, 0];
    if (voice.opEnable[fbOp]) modInput[fbOp] += (fbPrev1 + fbPrev2) * 0.5 * FB_SCALE[voice.feedback];
    const opOut = [0, 0, 0, 0];
    for (let op = 3; op >= 0; op--) {
      if (!voice.opEnable[op]) { opOut[op] = 0; continue; }
      const phaseMod = phase * ratios[op] + modInput[op] * 5.0;
      const val = Math.sin(phaseMod) * envs[op] * levels[op];
      opOut[op] = val;
      for (const c of connections) if (c.mod === op) modInput[c.car] += val;
    }
    fbPrev2 = fbPrev1; fbPrev1 = opOut[fbOp];

    let s = 0;
    for (const c of carriers) s += opOut[c];
    raw[i] = Math.max(-1, Math.min(1, carriers.length ? s / carriers.length : s));
    phase += phaseInc;
  }

  // min/max envelope (downsample to 256 bins)
  const bins = 256;
  const binSize = Math.floor(N / bins);
  const mn = new Float32Array(bins);
  const mx = new Float32Array(bins);
  for (let b = 0; b < bins; b++) {
    let lo = 1, hi = -1;
    for (let j = 0; j < binSize; j++) {
      const v = raw[b * binSize + j];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    mn[b] = lo; mx[b] = hi;
  }
  return { raw, minMax: { min: mn, max: mx }, opEnvelopes: envAmpsPerOp };
}

export function computeHarmonicSpectrum(samples: Float32Array): Float32Array {
  const N = samples.length;
  const M = Math.floor(N / 2) + 1;
  const out = new Float32Array(M);
  for (let k = 0; k < M; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const ang = (2 * Math.PI * k * n) / N;
      re += samples[n] * Math.cos(ang);
      im -= samples[n] * Math.sin(ang);
    }
    out[k] = Math.sqrt(re * re + im * im) / N;
  }
  // normalize to max
  let maxv = 0;
  for (let k = 0; k < M; k++) if (out[k] > maxv) maxv = out[k];
  if (maxv > 0) for (let k = 0; k < M; k++) out[k] /= maxv;
  return out;
}
