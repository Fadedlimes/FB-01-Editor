import { describe, it, expect } from 'vitest';
import { ALGORITHM_TOPOLOGIES } from '../fb01Model';
import { generateRandomVoice, generateRandomBank, encodeBankDump } from '../fb01Randomizer';
import { createInitVoice } from '../fb01Codec';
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

  it('encodeBankDump bank 1/2 header bytes and padding', () => {
    const voices = [createInitVoice()];
    const b1 = encodeBankDump(voices, { sysChannel: 2, bankNumber: 1, bankName: 'UserBnk' });
    expect(b1.length).toBe(0x18DB);
    expect(b1[0]).toBe(0xF0); expect(b1[1]).toBe(0x43); expect(b1[2]).toBe(0x75);
    expect(b1[3]).toBe(2); expect(b1[6]).toBe(1); expect(b1[7]).toBe(0); expect(b1[8]).toBe(0x40);
    let hsum = 0; for (let x = 9; x < 9 + 64; x++) hsum += b1[x];
    expect(b1[73]).toBe((-hsum) & 0x7F);
    const off = 74; let vsum = 0; for (let x = 0; x < 128; x++) vsum += b1[off + 2 + x];
    expect(b1[off + 0x82]).toBe((-vsum) & 0x7F);
    const b2 = encodeBankDump(voices, { sysChannel: 2, bankNumber: 2, bankName: 'UserBnk' });
    expect(b2[6]).toBe(2);
    const parsed = parseBankDump(b1);
    expect(parsed.length).toBe(48);
  });

  it('encodeBankDump pads 5 voices to 48', () => {
    const voices = Array.from({ length: 5 }, () => createInitVoice());
    const bytes = encodeBankDump(voices, { sysChannel: 0, bankNumber: 1, bankName: 'PadTst' });
    expect(bytes.length).toBe(0x18DB);
    const parsed = parseBankDump(bytes);
    expect(parsed.length).toBe(48);
  });
});
