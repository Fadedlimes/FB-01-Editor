import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  decodeVoiceDump,
  encodeVoiceDump,
  encodeVoiceParamChange,
  encodeOperatorParamChange,
  encodeInstrumentParamChange,
  encodeConfigParamChange,
  createInitVoice,
  extractVoicesFromBytes,
} from '../fb01Codec';

const patchesDir = path.resolve(process.cwd(), '..', 'FB-01 Original Patches');

function listPatches(): string[] {
  return fs.readdirSync(patchesDir).filter((f) => f.endsWith('.syx')).sort();
}

function readPatch(name: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(patchesDir, name)));
}

describe.skipIf(!fs.existsSync(patchesDir))('FB-01 codec (local patch fixtures)', () => {
  it('loads 336 patches', () => {
    const files = listPatches();
    expect(files.length).toBe(336);
  });

  it('decodes all 336 patches with valid checksum', () => {
    for (const f of listPatches()) {
      const raw = readPatch(f);
      expect(() => decodeVoiceDump(raw)).not.toThrow();
    }
  });

  it('round-trips all 336 patches byte-for-byte', () => {
    let mismatches = 0;
    for (const f of listPatches()) {
      const raw = readPatch(f);
      const voice = decodeVoiceDump(raw);
      const enc = encodeVoiceDump(voice, raw[3]);
      if (enc.length !== raw.length) { mismatches++; console.log('len mismatch', f); continue; }
      let diff = -1;
      for (let i = 0; i < raw.length; i++) if (enc[i] !== raw[i]) { diff = i; break; }
      if (diff !== -1) {
        mismatches++;
        if (mismatches <= 5) console.log('DIFF', f, 'at', diff, 'raw', raw[diff], 'enc', enc[diff]);
      }
    }
    expect(mismatches).toBe(0);
  });

  it('spot-checks EBass', () => {
    const raw = readPatch('1-(A).10.EBass.syx');
    const v = decodeVoiceDump(raw);
    expect(v.name.trim()).toBe('EBass');
    expect(v.algorithm).toBe(0);
    expect(v.feedback).toBe(3);
    // OP1 is operators[0]
    expect(v.operators[0].tl).toBe(0);
    expect(v.operators[0].mul).toBe(1);
    expect(v.operators[0].ar).toBe(28);
    expect(v.operators[0].d1r).toBe(1);
    expect(v.operators[0].d2r).toBe(5);
    expect(v.operators[0].sl).toBe(2);
    expect(v.operators[0].rr).toBe(6);
  });

  it('spot-checks NewEP5', () => {
    const raw = readPatch('4-(ROM-2).20.NewEP5.syx');
    const v = decodeVoiceDump(raw);
    expect(v.name.trim()).toBe('NewEP5');
    expect(v.algorithm).toBe(4);
    expect(v.feedback).toBe(7);
  });
});

describe('FB-01 codec', () => {
  it('real-time SysEx packets', () => {
    const algo = encodeVoiceParamChange(0, 0, 0x0C, 0xD8);
    expect(Array.from(algo)).toEqual([0xF0, 0x43, 0x75, 0x00, 0x18, 0x4C, 0x08, 0x0D, 0xF7]);

    const op1tl = encodeOperatorParamChange(0, 0, 0, 0, 0x00);
    expect(Array.from(op1tl)).toEqual([0xF0, 0x43, 0x75, 0x00, 0x18, 0x68, 0x00, 0x00, 0xF7]);

    const op4tl = encodeOperatorParamChange(0, 0, 3, 0, 0x25);
    expect(Array.from(op4tl)).toEqual([0xF0, 0x43, 0x75, 0x00, 0x18, 0x50, 0x05, 0x02, 0xF7]);

    const instVol = encodeInstrumentParamChange(0, 0, 8, 100);
    expect(Array.from(instVol)).toEqual([0xF0, 0x43, 0x75, 0x00, 0x18, 0x08, 100, 0xF7]);

    const cfg = encodeConfigParamChange(0, 0x24, 100);
    expect(Array.from(cfg)).toEqual([0xF0, 0x43, 0x75, 0x00, 0x10, 0x24, 100, 0xF7]);
  });

  it('round-trips a synthetic init voice byte-for-byte', () => {
    const voice = createInitVoice();
    const encoded = encodeVoiceDump(voice, 0);
    expect(encoded.length).toBe(139);
    const decoded = decodeVoiceDump(encoded);
    expect(decoded.name.trim()).toBe('Init');
    const reencoded = encodeVoiceDump(decoded, 0);
    expect(Array.from(reencoded)).toEqual(Array.from(encoded));
  });

  it('extracts a synthetic 139-byte voice dump', () => {
    const raw = encodeVoiceDump(createInitVoice(), 0);
    const voices = extractVoicesFromBytes(raw);
    expect(voices.length).toBe(1);
    expect(voices[0].name.trim()).toBe('Init');
  });
});

describe('createInitVoice', () => {
  it('has correct envelope and clean bytes', () => {
    const v = createInitVoice();
    expect(v.operators[0].ar).toBe(31);
    expect(v.operators[0].rr).toBe(8);
    expect(v.operators[0].tl).toBe(0);
    // check payload bytes <= 0x0F
    const b = encodeVoiceDump(v, 0);
    for (let i = 9; i < 9 + 128; i++) expect(b[i]).toBeLessThanOrEqual(0x0F);
  });
});

describe('poly polarity', () => {
  it('encode/decode poly', () => {
    const base = createInitVoice();
    const vTrue = { ...base, poly: true, rawParams: new Uint8Array(base.rawParams) };
    const vFalse = { ...base, poly: false, rawParams: new Uint8Array(base.rawParams) };
    const eT = encodeVoiceDump(vTrue, 0);
    const eF = encodeVoiceDump(vFalse, 0);
    const idx = 9 + 0x3A * 2;
    expect((eT[idx] & 0x0F) | ((eT[idx + 1] & 0x0F) << 4)).toBe(0x00); // bit7 0
    expect((eF[idx] & 0x0F) | ((eF[idx + 1] & 0x0F) << 4)).toBe(0x80); // bit7 1
  });

  it.skipIf(!fs.existsSync(patchesDir))('decodes fixture poly values (MonoSyn / EBass)', () => {
    const mono = readPatch('6-(ROM-4).12.MonoSyn.syx');
    const ebass = readPatch('1-(A).10.EBass.syx');
    expect(decodeVoiceDump(mono).poly).toBe(false);
    expect(decodeVoiceDump(ebass).poly).toBe(true);
  });
});
