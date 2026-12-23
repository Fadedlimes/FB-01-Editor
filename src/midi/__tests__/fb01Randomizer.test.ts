import { describe, it, expect } from 'vitest';
import { ALGORITHM_TOPOLOGIES } from '../fb01Model';
import { generateRandomVoice, generateRandomBank, encodeBankDump } from '../fb01Randomizer';
import { parseBankDump } from '../fb01Session';
import { renderTimePreview } from '../../dsp/fmEngine';

describe('fb01Randomizer', () => {
  it('poly polarity by archetype', () => {
    expect(generateRandomVoice('Bass').poly).toBe(false);
    expect(generateRandomVoice('Pluck').poly).toBe(false);
    expect(generateRandomVoice('Pad').poly).toBe(true);
    expect(generateRandomVoice('Keys').poly).toBe(true);
    expect(generateRandomVoice('Brass').poly).toBe(true);
    expect(generateRandomVoice('Bell').poly).toBe(true);
  });
  it('generateRandomVoice valid', () => {
    const v = generateRandomVoice();
    expect(v.operators.length).toBe(4);
  });
  it('generateRandomBank + encodeBankDump round-trips', () => {
    const voices = generateRandomBank();
    expect(voices.length).toBe(48);
    const bytes = encodeBankDump(voices, 0);
    expect(bytes.length).toBe(0x18DB);
    const parsed = parseBankDump(bytes);
    expect(parsed.length).toBe(48);
  });
  it('constraints across 48 voices', () => {
    const voices = generateRandomBank();
    for (const v of voices) {
      expect(Math.abs(v.transpose)).toBeLessThanOrEqual(12);
      const topo = ALGORITHM_TOPOLOGIES[v.algorithm + 1];
      const carriers = topo.carriers;
      const audible = carriers.some((c: number) => v.opEnable[c] && v.operators[c].tl <= 20 && v.operators[c].ar >= 10);
      expect(audible).toBe(true);
    }
  });
  it('renderTimePreview non-silent on all 48', () => {
    const voices = generateRandomBank();
    for (const v of voices) {
      const r = renderTimePreview(v, { sampleRate: 4000, duration: 0.2, gateDuration: 0.1 });
      let rms = 0;
      for (let i = 0; i < r.raw.length; i++) rms += r.raw[i] * r.raw[i];
      rms = Math.sqrt(rms / r.raw.length);
      expect(Number.isFinite(rms)).toBe(true);
      expect(rms).toBeGreaterThan(0.02);
    }
  });
});
