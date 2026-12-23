import type { FB01Voice, FB01Operator, FB01Instrument } from './fb01Model';

const VOICE_LEN = 139;
const VOICE_PARAM_OFF = 9;
const VOICE_PARAM_COUNT = 64;

function getParam(bytes: Uint8Array, rawIdx: number): number {
  const i = VOICE_PARAM_OFF + rawIdx * 2;
  return (bytes[i] & 0x0F) | ((bytes[i + 1] & 0x0F) << 4);
}

function opRawBase(opIndex0to3: number): number {
  // dump order OP4,OP3,OP2,OP1 -> OP1 at raw 0x28
  return 0x28 - opIndex0to3 * 8;
}

function decodeOperator(raw: Uint8Array, base: number): FB01Operator {
  const p = (k: number) => raw[base + k];
  return {
    tl: p(0) & 0x7F,
    klsType: ((p(1) >> 7) & 1) | (((p(3) >> 6) & 1) << 1),
    velSensTl: (p(1) >> 4) & 0x07,
    klsDepth: (p(2) >> 4) & 0x0F,
    adjust: p(2) & 0x0F,
    fine: (p(3) >> 4) & 0x07,
    mul: p(3) & 0x0F,
    krsDepth: (p(4) >> 6) & 0x03,
    ar: p(4) & 0x1F,
    am: (((p(5) >> 7) & 1) === 1),
    velSensAr: (p(5) >> 5) & 0x03,
    d1r: p(5) & 0x1F,
    dt2: (p(6) >> 6) & 0x03,
    d2r: p(6) & 0x1F,
    sl: (p(7) >> 4) & 0x0F,
    rr: p(7) & 0x0F,
  };
}

export function decodeVoiceDump(bytes: Uint8Array): FB01Voice {
  if (bytes.length !== VOICE_LEN) throw new Error(`bad length ${bytes.length}`);
  if (bytes[0] !== 0xF0 || bytes[1] !== 0x43 || bytes[2] !== 0x75) throw new Error('bad header');
  if (bytes[4] !== 0x08 || bytes[5] !== 0x00 || bytes[6] !== 0x00) throw new Error('bad voice header');
  if (bytes[7] !== 0x01 || bytes[8] !== 0x00) throw new Error('bad voice marker');
  if (bytes[138] !== 0xF7) throw new Error('missing F7');
  // checksum
  let sum = 0;
  for (let i = VOICE_PARAM_OFF; i < VOICE_PARAM_OFF + 128; i++) sum += bytes[i];
  const calc = (-sum) & 0x7F;
  if (calc !== bytes[137]) throw new Error(`checksum mismatch: got ${bytes[137]} calc ${calc}`);

  const rawParams = new Uint8Array(VOICE_PARAM_COUNT);
  for (let i = 0; i < VOICE_PARAM_COUNT; i++) rawParams[i] = getParam(bytes, i);

  const nameChars = Array.from({ length: 7 }, (_, i) => rawParams[i]);
  const nameStr = nameChars.map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : ' ')).join('');

  const operators: FB01Operator[] = [0, 1, 2, 3].map((opIdx) =>
    decodeOperator(rawParams, opRawBase(opIdx))
  );

  return {
    name: nameStr,
    userCode: rawParams[7],
    lfoSpeed: rawParams[8],
    lfoLoad: ((rawParams[9] >> 7) & 1) === 1,
    lfoAmd: rawParams[9] & 0x7F,
    lfoSync: ((rawParams[10] >> 7) & 1) === 1,
    lfoPmd: rawParams[10] & 0x7F,
    opEnable: [0, 1, 2, 3].map((i) => (((rawParams[11] >> (6 - i)) & 1) === 1)),
    algorithm: rawParams[0x0C] & 0x07,
    feedback: (rawParams[0x0C] >> 3) & 0x07,
    ams: rawParams[0x0D] & 0x03,
    pms: (rawParams[0x0D] >> 4) & 0x07,
    lfoWave: (rawParams[0x0E] >> 5) & 0x03,
    transpose: rawParams[0x0F] > 127 ? rawParams[0x0F] - 256 : rawParams[0x0F],
    poly: ((rawParams[0x3A] >> 7) & 1) === 0,
    portamento: rawParams[0x3A] & 0x7F,
    pitchbendRange: rawParams[0x3B] & 0x0F,
    controller: (rawParams[0x3B] >> 4) & 0x07,
    operators,
    rawParams,
  };
}

function applyFieldsToRaw(voice: FB01Voice, raw: Uint8Array): void {
  // name
  for (let i = 0; i < 7; i++) {
    const ch = i < voice.name.length ? voice.name.charCodeAt(i) : 32;
    raw[i] = ch >= 32 && ch < 127 ? ch : 32;
  }
  raw[7] = voice.userCode & 0xFF;
  raw[8] = voice.lfoSpeed & 0xFF;
  raw[9] = ((voice.lfoLoad ? 1 : 0) << 7) | (voice.lfoAmd & 0x7F);
  raw[10] = ((voice.lfoSync ? 1 : 0) << 7) | (voice.lfoPmd & 0x7F);
  // opEnable bits 6..3
  let b = raw[11] & ~0x78;
  for (let i = 0; i < 4; i++) if (voice.opEnable[i]) b |= 1 << (6 - i);
  raw[11] = b;
  raw[0x0C] = (raw[0x0C] & ~0x3F) | ((voice.feedback & 0x07) << 3) | (voice.algorithm & 0x07);
  raw[0x0D] = (raw[0x0D] & ~0x73) | ((voice.pms & 0x07) << 4) | (voice.ams & 0x03);
  raw[0x0E] = (raw[0x0E] & ~0x60) | ((voice.lfoWave & 0x03) << 5);
  raw[0x0F] = voice.transpose & 0xFF;
  raw[0x3A] = ((voice.poly ? 0 : 1) << 7) | (voice.portamento & 0x7F);
  raw[0x3B] = ((voice.controller & 0x07) << 4) | (voice.pitchbendRange & 0x0F);

  for (let opIdx = 0; opIdx < 4; opIdx++) {
    const op = voice.operators[opIdx];
    const base = opRawBase(opIdx);
    // preserve unused high bit of TL
    raw[base + 0] = (raw[base + 0] & ~0x7F) | (op.tl & 0x7F);
    // 0x01: bit7 klsType bit0, bits4-6 velSensTl, preserve bits0-3
    raw[base + 1] = (raw[base + 1] & 0x0F) | ((op.klsType & 1) << 7) | ((op.velSensTl & 0x07) << 4);
    raw[base + 2] = ((op.klsDepth & 0x0F) << 4) | (op.adjust & 0x0F);
    // 0x03: bit6 klsType bit1, bits4-6 fine, bits0-3 mul (bit6 shared with fine top)
    raw[base + 3] = (raw[base + 3] & ~0x7F) | (((op.klsType >> 1) & 1) << 6) | ((op.fine & 0x07) << 4) | (op.mul & 0x0F);
    // ensure bit6 consistent: fine top bit should equal klsType bit1; already ORed
    raw[base + 4] = ((op.krsDepth & 0x03) << 6) | (op.ar & 0x1F) | (raw[base + 4] & 0x20); // preserve bit5
    raw[base + 5] = ((op.am ? 1 : 0) << 7) | ((op.velSensAr & 0x03) << 5) | (op.d1r & 0x1F);
    raw[base + 6] = ((op.dt2 & 0x03) << 6) | (op.d2r & 0x1F);
    raw[base + 7] = ((op.sl & 0x0F) << 4) | (op.rr & 0x0F);
  }
}

export function encodeVoiceDump(voice: FB01Voice, sysChannel: number = 0): Uint8Array {
  const raw = new Uint8Array(voice.rawParams && voice.rawParams.length === 64 ? voice.rawParams : new Uint8Array(64));
  // work on copy
  const r = new Uint8Array(raw);
  applyFieldsToRaw(voice, r);
  const out = new Uint8Array(VOICE_LEN);
  out[0] = 0xF0; out[1] = 0x43; out[2] = 0x75; out[3] = sysChannel & 0x0F;
  out[4] = 0x08; out[5] = 0x00; out[6] = 0x00; out[7] = 0x01; out[8] = 0x00;
  for (let i = 0; i < 64; i++) {
    out[9 + i * 2] = r[i] & 0x0F;
    out[9 + i * 2 + 1] = (r[i] >> 4) & 0x0F;
  }
  let sum = 0;
  for (let i = 9; i < 9 + 128; i++) sum += out[i];
  out[137] = (-sum) & 0x7F;
  out[138] = 0xF7;
  return out;
}

export function encodeVoiceParamChange(sysChannel: number, instrument: number, rawParamIdx: number, value: number): Uint8Array {
  const v = value & 0xFF;
  return new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x18 + (instrument & 0x07), (rawParamIdx & 0x3F) + 0x40, v & 0x0F, (v >> 4) & 0x0F, 0xF7]);
}

export function encodeOperatorParamChange(sysChannel: number, instrument: number, opIndex0to3: number, opParamIdx0to7: number, value: number): Uint8Array {
  const paramId = (opParamIdx0to7 & 0x07) + (3 - opIndex0to3) * 8 + 0x50;
  const v = value & 0xFF;
  return new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x18 + (instrument & 0x07), paramId, v & 0x0F, (v >> 4) & 0x0F, 0xF7]);
}

export function encodeInstrumentParamChange(sysChannel: number, instrument: number, paramIdx: number, value: number): Uint8Array {
  return new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x18 + (instrument & 0x07), paramIdx & 0x1F, value & 0x7F, 0xF7]);
}

export function encodeConfigParamChange(sysChannel: number, paramIdx: number, value: number): Uint8Array {
  return new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x10, paramIdx & 0x7F, value & 0x7F, 0xF7]);
}

export function decodeInstrumentDump(bytes: Uint8Array): FB01Instrument {
  // 16 single-byte params
  const raw = bytes.slice(0, 16);
  return {
    numNotes: raw[0] & 0x0F,
    midiChannel: raw[1] & 0x0F,
    upper: raw[2],
    lower: raw[3],
    bank: raw[4] & 0x07,
    voice: raw[5],
    detune: raw[6] > 63 ? raw[6] + 0x80 : raw[6],
    transpose: raw[7] & 0x07,
    volume: raw[8],
    pan: raw[9],
    lfo: (raw[10] & 0x01) === 1,
    portamento: raw[11],
    pitchbend: raw[12] & 0x0F,
    poly: (raw[13] & 0x01) === 1,
    controller: raw[14] & 0x07,
    raw: new Uint8Array(raw),
  };
}

export function extractVoicesFromBytes(bytes: Uint8Array): { name: string; bytes: Uint8Array }[] {
  const out: { name: string; bytes: Uint8Array }[] = [];
  let i = 0;
  while (i < bytes.length) {
    // find F0
    while (i < bytes.length && bytes[i] !== 0xF0) i++;
    if (i >= bytes.length) break;
    // find F7
    let j = i;
    while (j < bytes.length && bytes[j] !== 0xF7) j++;
    if (j >= bytes.length) break;
    const chunk = bytes.slice(i, j + 1);
    if (chunk.length === 139) {
      try {
        const v = decodeVoiceDump(chunk);
        out.push({ name: v.name.trim() || 'Voice', bytes: chunk });
      } catch {}
    }
    i = j + 1;
  }
  if (out.length === 0 && bytes.length === 139) {
    try { const v = decodeVoiceDump(bytes); out.push({ name: v.name.trim() || 'Voice', bytes }); } catch {}
  }
  if (out.length === 0) {
    const isBank = bytes.length >= 6363 && bytes[0] === 0xF0 && bytes[1] === 0x43 && bytes[2] === 0x75 && bytes[7] === 0x00 && bytes[8] === 0x40;
    if (isBank) {
      for (let v = 0; v < 48; v++) {
        const off = 74 + v * 131;
        if (off + 131 > bytes.length) break;
        if (bytes[off] !== 0x01 || bytes[off + 1] !== 0x00) continue;
        const nibbles = bytes.slice(off + 2, off + 2 + 128);
        const dump = new Uint8Array(139);
        dump[0] = 0xF0; dump[1] = 0x43; dump[2] = 0x75; dump[3] = (bytes[3] || 0) & 0x0F;
        dump[4] = 0x08; dump[5] = 0x00; dump[6] = 0x00; dump[7] = 0x01; dump[8] = 0x00;
        dump.set(nibbles, 9);
        let sum = 0;
        for (let x = 9; x < 9 + 128; x++) sum += dump[x];
        dump[137] = (-sum) & 0x7F;
        dump[138] = 0xF7;
        try { const v = decodeVoiceDump(dump); out.push({ name: v.name.trim() || 'Voice', bytes: dump }); } catch {}
      }
    } else {
      let k = 0;
      while (k < bytes.length - 131) {
        if (bytes[k] === 0x01 && bytes[k + 1] === 0x00) {
          const nibbles = bytes.slice(k + 2, k + 2 + 128);
          const dump = new Uint8Array(139);
          dump[0] = 0xF0; dump[1] = 0x43; dump[2] = 0x75; dump[3] = (bytes[3] || 0) & 0x0F;
          dump[4] = 0x08; dump[5] = 0x00; dump[6] = 0x00; dump[7] = 0x01; dump[8] = 0x00;
          dump.set(nibbles, 9);
          let sum = 0;
          for (let x = 9; x < 9 + 128; x++) sum += dump[x];
          dump[137] = (-sum) & 0x7F;
          dump[138] = 0xF7;
          try { const v = decodeVoiceDump(dump); out.push({ name: v.name.trim() || 'Voice', bytes: dump }); } catch {}
          k += 131;
        } else {
          k++;
        }
      }
    }
  }
  return out;
}

export function createInitVoice(): FB01Voice {
  const makeOp = (): FB01Operator => ({
    tl: 0, klsType: 0, velSensTl: 0, klsDepth: 0, adjust: 0,
    fine: 0, mul: 1, krsDepth: 0, ar: 31, am: false, velSensAr: 0,
    d1r: 0, dt2: 0, d2r: 0, sl: 0, rr: 8,
  });
  const initVoice: FB01Voice = {
    name: 'Init   ',
    userCode: 0,
    lfoSpeed: 0,
    lfoLoad: false,
    lfoAmd: 0,
    lfoSync: false,
    lfoPmd: 0,
    opEnable: [true, false, false, false],
    algorithm: 0,
    feedback: 0,
    ams: 0,
    pms: 0,
    lfoWave: 0,
    transpose: 0,
    poly: true,
    portamento: 0,
    pitchbendRange: 0,
    controller: 0,
    operators: [makeOp(), makeOp(), makeOp(), makeOp()],
    rawParams: new Uint8Array(64),
  };
  const bytes = encodeVoiceDump(initVoice, 0);
  return decodeVoiceDump(bytes);
}
