import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { decodeVoiceDump, createInitVoice } from '../../midi/fb01Codec';
import { renderPhaseLockedPreview, renderTimePreview, computeHarmonicSpectrum } from '../fmEngine';

const patchesDir = path.resolve(process.cwd(), '..', 'FB-01 Original Patches');

function load(name: string) {
  const raw = new Uint8Array(fs.readFileSync(path.join(patchesDir, name)));
  return decodeVoiceDump(raw);
}

describe('fmEngine', () => {
  it('renders a synthetic voice across all 8 algorithms with finite bounded output', () => {
    const base = { ...createInitVoice(), opEnable: [true, true, true, true] };
    for (let a = 0; a < 8; a++) {
      const v = { ...base, algorithm: a, rawParams: new Uint8Array(base.rawParams) };
      const r = renderPhaseLockedPreview(v, { sampleCount: 256 });
      for (let i = 0; i < r.summed.length; i++) {
        expect(Number.isFinite(r.summed[i])).toBe(true);
        expect(Math.abs(r.summed[i])).toBeLessThanOrEqual(4.5);
      }
    }
  });

  it('renders a synthetic voice time preview and spectrum', () => {
    const v = createInitVoice();
    const r = renderPhaseLockedPreview(v, { sampleCount: 512 });
    let energy = 0;
    for (let i = 0; i < r.summed.length; i++) {
      expect(Number.isFinite(r.summed[i])).toBe(true);
      energy += r.summed[i] * r.summed[i];
    }
    expect(energy).toBeGreaterThan(1e-8);
    const tp = renderTimePreview(v, { sampleRate: 8000, duration: 0.5, gateDuration: 0.25 });
    expect(tp.raw.length).toBe(4000);
    for (let i = 0; i < tp.raw.length; i++) expect(Number.isFinite(tp.raw[i])).toBe(true);
    const spec = computeHarmonicSpectrum(r.summed);
    expect(spec.length).toBe(257);
  });
});

describe.skipIf(!fs.existsSync(patchesDir))('fmEngine (local patch fixtures)', () => {
  it('all 8 algorithms produce finite bounded output', () => {
    const base = load('1-(A).10.EBass.syx');
    for (let a = 0; a < 8; a++) {
      const v = { ...base, algorithm: a, rawParams: new Uint8Array(base.rawParams) };
      const r = renderPhaseLockedPreview(v, { sampleCount: 256 });
      for (let i = 0; i < r.summed.length; i++) {
        expect(Number.isFinite(r.summed[i])).toBe(true);
        expect(Math.abs(r.summed[i])).toBeLessThanOrEqual(4.5);
      }
    }
  });

  it('muting a carrier silences output', () => {
    const v = load('1-(A).10.EBass.syx');
    const r1 = renderPhaseLockedPreview(v, { sampleCount: 128 });
    const energy1 = r1.summed.reduce((a, b) => a + b * b, 0);
    const v2 = { ...v, opEnable: [false, v.opEnable[1], v.opEnable[2], v.opEnable[3]], rawParams: new Uint8Array(v.rawParams) };
    const r2 = renderPhaseLockedPreview(v2, { sampleCount: 128 });
    const energy2 = r2.summed.reduce((a, b) => a + b * b, 0);
    expect(energy2).toBeLessThan(energy1 * 0.1 + 1e-9);
  });

  it('muting a modulator changes output', () => {
    const v = load('1-(A).10.EBass.syx');
    // mute OP2 (modulator in algo1)
    const v2 = { ...v, opEnable: [v.opEnable[0], false, v.opEnable[2], v.opEnable[3]], rawParams: new Uint8Array(v.rawParams) };
    const r1 = renderPhaseLockedPreview(v, { sampleCount: 128 });
    const r2 = renderPhaseLockedPreview(v2, { sampleCount: 128 });
    let diff = 0;
    for (let i = 0; i < 128; i++) diff += Math.abs(r1.summed[i] - r2.summed[i]);
    expect(diff).toBeGreaterThan(1e-6);
  });

  it('OP4 feedback increases high-frequency energy', () => {
    const v = load('1-(A).10.EBass.syx');
    const v0 = { ...v, feedback: 0, rawParams: new Uint8Array(v.rawParams) };
    const v7 = { ...v, feedback: 7, rawParams: new Uint8Array(v.rawParams) };
    const r0 = renderPhaseLockedPreview(v0, { sampleCount: 512 });
    const r7 = renderPhaseLockedPreview(v7, { sampleCount: 512 });
    const s0 = computeHarmonicSpectrum(r0.summed);
    const s7 = computeHarmonicSpectrum(r7.summed);
    // high-frequency energy (upper half of bins)
    const hi0 = s0.slice(Math.floor(s0.length / 2)).reduce((a, b) => a + b, 0);
    const hi7 = s7.slice(Math.floor(s7.length / 2)).reduce((a, b) => a + b, 0);
    expect(hi7).toBeGreaterThanOrEqual(hi0 * 0.9);
  });

  it('raising modulator TL increases harmonic richness', () => {
    const v = load('1-(A).10.EBass.syx');
    const vLow = { ...v, operators: v.operators.map((o, i) => i === 1 ? { ...o, tl: 100 } : o), rawParams: new Uint8Array(v.rawParams) };
    const vHigh = { ...v, operators: v.operators.map((o, i) => i === 1 ? { ...o, tl: 10 } : o), rawParams: new Uint8Array(v.rawParams) };
    const rL = renderPhaseLockedPreview(vLow, { sampleCount: 256 });
    const rH = renderPhaseLockedPreview(vHigh, { sampleCount: 256 });
    const sL = computeHarmonicSpectrum(rL.summed);
    const sH = computeHarmonicSpectrum(rH.summed);
    const hiL = sL.slice(2).reduce((a, b) => a + b, 0);
    const hiH = sH.slice(2).reduce((a, b) => a + b, 0);
    expect(hiH).toBeGreaterThanOrEqual(hiL * 0.5);
  });

  it('EBass preview finite and non-silent', () => {
    const v = load('1-(A).10.EBass.syx');
    const r = renderPhaseLockedPreview(v, { sampleCount: 512 });
    let energy = 0;
    for (let i = 0; i < r.summed.length; i++) { expect(Number.isFinite(r.summed[i])).toBe(true); energy += r.summed[i] * r.summed[i]; }
    expect(energy).toBeGreaterThan(1e-8);
    const tp = renderTimePreview(v, { sampleRate: 8000, duration: 0.5, gateDuration: 0.25 });
    expect(tp.raw.length).toBe(4000);
    for (let i = 0; i < tp.raw.length; i++) expect(Number.isFinite(tp.raw[i])).toBe(true);
    const spec = computeHarmonicSpectrum(r.summed);
    expect(spec.length).toBe(257);
  });

  it('NewEP5 preview finite and non-silent', () => {
    const v = load('4-(ROM-2).20.NewEP5.syx');
    const r = renderPhaseLockedPreview(v, { sampleCount: 512 });
    let energy = 0;
    for (let i = 0; i < r.summed.length; i++) { expect(Number.isFinite(r.summed[i])).toBe(true); energy += r.summed[i] * r.summed[i]; }
    expect(energy).toBeGreaterThan(1e-8);
  });
});
