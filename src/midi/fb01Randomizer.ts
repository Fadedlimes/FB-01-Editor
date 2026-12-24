import type { FB01Voice, FB01Operator } from '../midi/fb01Model';
import { encodeVoiceDump, decodeVoiceDump, createInitVoice } from './fb01Codec';
import { ALGORITHM_TOPOLOGIES } from '../midi/fb01Model';

const ARCHETYPES = ['Bass', 'Keys', 'Brass', 'Pad', 'Pluck', 'Bell'] as const;
type Archetype = typeof ARCHETYPES[number];

const ALGO_PREFS: Record<Archetype, number[]> = {
  Bass: [0, 1, 2, 3, 4],
  Keys: [2, 3, 4, 5, 6],
  Brass: [0, 1, 2, 3, 4],
  Pad: [0, 1, 2, 3, 4],
  Pluck: [2, 3, 4, 5, 6],
  Bell: [2, 3, 4, 5, 6, 7],
};

const CARRIER_RATIOS = [1, 2, 0]; // 0 -> 0.5
const MOD_RATIOS = [0, 1, 2, 3, 4, 5, 7];

function rnd(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

function envFor(arch: Archetype, isCarrier: boolean): Partial<FB01Operator> {
  if (arch === 'Pad') {
    return isCarrier
      ? { ar: rnd(10, 20), d1r: rnd(2, 10), sl: rnd(0, 4), d2r: rnd(0, 4), rr: rnd(3, 7) }
      : { ar: rnd(8, 24), d1r: rnd(8, 24), sl: rnd(0, 4), d2r: rnd(0, 4), rr: rnd(3, 7) };
  }
  if (arch === 'Bass' || arch === 'Brass') {
    return isCarrier
      ? { ar: rnd(24, 31), d1r: rnd(6, 16), sl: rnd(1, 6), d2r: rnd(0, 6), rr: rnd(6, 11) }
      : { ar: rnd(8, 24), d1r: rnd(8, 24), sl: rnd(1, 6), d2r: rnd(0, 6), rr: rnd(6, 11) };
  }
  if (arch === 'Keys') {
    return isCarrier
      ? { ar: rnd(28, 31), d1r: rnd(8, 18), sl: rnd(3, 8), d2r: rnd(4, 10), rr: rnd(5, 9) }
      : { ar: rnd(8, 24), d1r: rnd(8, 24), sl: rnd(3, 8), d2r: rnd(4, 10), rr: rnd(5, 9) };
  }
  if (arch === 'Pluck') {
    return isCarrier
      ? { ar: rnd(28, 31), d1r: rnd(12, 22), sl: rnd(7, 13), d2r: rnd(4, 12), rr: rnd(6, 10) }
      : { ar: rnd(8, 24), d1r: rnd(8, 24), sl: rnd(7, 13), d2r: rnd(4, 12), rr: rnd(6, 10) };
  }
  // Bell
  return isCarrier
    ? { ar: rnd(29, 31), d1r: rnd(6, 14), sl: rnd(6, 12), d2r: rnd(4, 10), rr: rnd(3, 7) }
    : { ar: rnd(8, 24), d1r: rnd(8, 24), sl: rnd(6, 12), d2r: rnd(4, 10), rr: rnd(3, 7) };
}

function makeOp(isCarrier: boolean, arch: Archetype): FB01Operator {
  const env = envFor(arch, isCarrier);
  if (isCarrier) {
    return {
      tl: rnd(0, 20),
      klsType: rnd(0, 1),
      velSensTl: rnd(0, 3),
      klsDepth: rnd(0, 5),
      adjust: rnd(0, 4),
      fine: rnd(2, 5),
      mul: pick(CARRIER_RATIOS),
      krsDepth: rnd(0, 2),
      ar: env.ar!,
      am: false,
      velSensAr: rnd(0, 2),
      d1r: env.d1r!,
      dt2: 0,
      d2r: env.d2r!,
      sl: env.sl!,
      rr: env.rr!,
    };
  }
  const modRatios = arch === 'Bell' ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 14] : arch === 'Keys' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : MOD_RATIOS;
  return {
    tl: rnd(18, 62),
    klsType: rnd(0, 3),
    velSensTl: rnd(0, 7),
    klsDepth: rnd(0, 5),
    adjust: rnd(0, 4),
    fine: rnd(0, 7),
    mul: pick(modRatios),
    krsDepth: rnd(0, 3),
    ar: env.ar!,
    am: Math.random() < 0.3,
    velSensAr: rnd(0, 3),
    d1r: env.d1r!,
    dt2: arch === 'Bell' || arch === 'Keys' ? rnd(0, 3) : 0,
    d2r: env.d2r!,
    sl: env.sl!,
    rr: env.rr!,
  };
}

export function generateRandomVoice(style?: Archetype): FB01Voice {
  const arch = style ?? pick([...ARCHETYPES]);
  const algo = pick(ALGO_PREFS[arch]);
  const topo = ALGORITHM_TOPOLOGIES[algo + 1];
  const carriers = topo.carriers;
  const modulators = [0, 1, 2, 3].filter((i) => !carriers.includes(i));

  const opEnable = [false, false, false, false];
  for (const c of carriers) opEnable[c] = true;
  // enable 1-2 modulators
  const numMods = Math.min(modulators.length, rnd(1, 2));
  for (let i = 0; i < numMods; i++) {
    const m = modulators.splice(Math.floor(Math.random() * modulators.length), 1)[0];
    if (m !== undefined) opEnable[m] = true;
  }

  const operators = [0, 1, 2, 3].map((i) => makeOp(carriers.includes(i), arch));
  // ensure carriers audible
  for (const c of carriers) {
    operators[c].tl = rnd(0, 20);
    operators[c].ar = Math.max(operators[c].ar, 20);
  }

  const transposeOpts = [-12, 0, 0, 0, 12];
  const voice: FB01Voice = {
    name: (arch.slice(0, 3) + rnd(0, 999).toString().padStart(3, '0')).slice(0, 7).padEnd(7, ' '),
    userCode: 0,
    lfoSpeed: rnd(40, 150),
    lfoLoad: false,
    lfoAmd: rnd(0, 20),
    lfoSync: false,
    lfoPmd: rnd(0, 20),
    opEnable,
    algorithm: algo,
    feedback: rnd(0, 5),
    ams: rnd(0, 1),
    pms: rnd(0, 2),
    lfoWave: rnd(0, 3),
    transpose: pick(transposeOpts),
    poly: !(arch === 'Bass' || arch === 'Pluck'),
    portamento: (arch === 'Bass' || arch === 'Pluck') && Math.random() < 0.25 ? rnd(5, 20) : 0,
    pitchbendRange: 2,
    controller: 0,
    operators,
    rawParams: new Uint8Array(64),
  };
  const bytes = encodeVoiceDump(voice, 0);
  return decodeVoiceDump(bytes);
}

export function generateRandomBank(): FB01Voice[] {
  const out: FB01Voice[] = [];
  for (let i = 0; i < 48; i++) {
    out.push(generateRandomVoice(ARCHETYPES[i % ARCHETYPES.length]));
  }
  return out;
}

export function encodeBankDump(voices: FB01Voice[], opts?: number | { sysChannel?: number; bankNumber?: number; bankName?: string }): Uint8Array {
  const options = typeof opts === 'number' ? { sysChannel: opts } : (opts || {});
  const sysChannel = (options.sysChannel ?? 0) & 0x0F;
  const bankNumber = options.bankNumber ?? 0;
  const bankName = (options.bankName ?? 'none').toString();
  if (voices.length > 48) throw new Error('Max 48 patches per FB-01 bank');
  const padded: FB01Voice[] = [...voices];
  while (padded.length < 48) padded.push(createInitVoice());
  const buf = new Uint8Array(0x18DB);
  buf[0] = 0xF0; buf[1] = 0x43; buf[2] = 0x75; buf[3] = sysChannel;
  buf[4] = 0x00; buf[5] = 0x00; buf[6] = bankNumber & 0x7F; buf[7] = 0x00; buf[8] = 0x40;
  const name = bankName.padEnd(8, ' ').slice(0, 8);
  for (let i = 0; i < 8; i++) {
    const ch = name.charCodeAt(i) & 0x7F;
    buf[9 + i * 2] = ch & 0x0F;
    buf[9 + i * 2 + 1] = (ch >> 4) & 0x0F;
  }
  let hsum = 0;
  for (let x = 9; x < 9 + 64; x++) hsum += buf[x];
  buf[73] = (-hsum) & 0x7F;
  const base = 0x4A;
  for (let v = 0; v < 48; v++) {
    const vb = base + v * 0x83;
    buf[vb] = 0x01; buf[vb + 1] = 0x00;
    const voiceBytes = encodeVoiceDump(padded[v], sysChannel);
    for (let x = 0; x < 128; x++) buf[vb + 2 + x] = voiceBytes[9 + x];
    let vsum = 0;
    for (let x = 0; x < 128; x++) vsum += buf[vb + 2 + x];
    buf[vb + 0x82] = (-vsum) & 0x7F;
  }
  buf[0x18DA] = 0xF7;
  return buf;
}
