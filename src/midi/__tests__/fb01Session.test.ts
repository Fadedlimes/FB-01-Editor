import { describe, it, expect, vi } from 'vitest';
import { MockMidiTransport } from '../midiTransport';
import { requestVoiceDump, uploadVoice, sendVoiceParam, sendOperatorParam, parseIncomingDump, requestBankDump, setMemoryProtect, parseBankDump, uploadBank, splitBankIntoPackets } from '../fb01Session';
import { createInitVoice, encodeVoiceDump } from '../fb01Codec';

describe('fb01Session', () => {
  it('dump request bytes', () => {
    const t = new MockMidiTransport();
    const spy = vi.spyOn(t, 'sendSysEx');
    requestVoiceDump(t, 0, 2);
    expect(Array.from(spy.mock.calls[0][0])).toEqual([0xF0, 0x43, 0x75, 0x00, 0x2A, 0x00, 0x00, 0xF7]);
  });

  it('upload voice uses instrument command byte', () => {
    const t = new MockMidiTransport();
    const v = createInitVoice();
    uploadVoice(t, 0, 1, v);
    const bytes = t.getLog()[0].hex.split(' ').map((x) => parseInt(x, 16));
    expect(bytes[0]).toBe(0xF0);
    expect(bytes[4]).toBe(0x09); // 0x08 + 1
  });

  it('sendVoiceParam', () => {
    const t = new MockMidiTransport();
    sendVoiceParam(t, 0, 0, 0x0C, 0x05);
    const bytes = t.getLog()[0].hex.split(' ').map((x) => parseInt(x, 16));
    expect(bytes[5]).toBe(0x4C);
  });

  it('sendOperatorParam OP1 TL -> 0x68', () => {
    const t = new MockMidiTransport();
    sendOperatorParam(t, 0, 0, 0, 0, 0x10);
    const bytes = t.getLog()[0].hex.split(' ').map((x) => parseInt(x, 16));
    expect(bytes[5]).toBe(0x68);
  });

  it('parseIncomingDump', () => {
    const raw = encodeVoiceDump(createInitVoice(), 0);
    const v = parseIncomingDump(raw);
    expect(v).not.toBeNull();
    expect(v!.name.trim()).toBe('Init');
  });
});

describe('bank & protect', () => {
  it('requestBankDump bank 1', () => {
    const t = new MockMidiTransport();
    requestBankDump(t, 0, 1);
    const b = t.getLog()[0].hex.split(' ').map((x: string) => parseInt(x, 16));
    expect(b).toEqual([0xF0, 0x43, 0x75, 0x00, 0x20, 0x00, 0x01, 0xF7]);
  });
  it('setMemoryProtect off', () => {
    const t = new MockMidiTransport();
    setMemoryProtect(t, 0, false);
    const b = t.getLog()[0].hex.split(' ').map((x: string) => parseInt(x, 16));
    expect(b).toEqual([0xF0, 0x43, 0x75, 0x00, 0x10, 0x21, 0x00, 0xF7]);
  });
});

describe('parseBankDump', () => {
  it('parses concatenated 139-byte dumps', () => {
    const raw = encodeVoiceDump(createInitVoice(), 0);
    const doubled = new Uint8Array(raw.length * 2);
    doubled.set(raw, 0); doubled.set(raw, raw.length);
    const vs = parseBankDump(doubled);
    expect(vs.length).toBe(2);
  });
});

describe('parseBankDump 48-voice', () => {
  it('decodes 48 voices from synthetic bank dump', () => {
    const bytes = new Uint8Array(6363);
    bytes[0] = 0xF0; bytes[1] = 0x43; bytes[2] = 0x75; bytes[3] = 0x00;
    bytes[4] = 0x00; bytes[5] = 0x00; bytes[6] = 0x01; bytes[7] = 0x00; bytes[8] = 0x40;
    // 64 header bytes (zeros)
    let off = 9 + 64 + 1; // skip header + checksum
    for (let v = 0; v < 48; v++) {
      bytes[off] = 0x01; bytes[off + 1] = 0x00;
      // name "VoiceNN" in first 7 nibble pairs
      const name = `Voice ${v}`.padEnd(7, ' ').slice(0, 7);
      for (let i = 0; i < 7; i++) {
        bytes[off + 2 + i * 2] = name.charCodeAt(i) & 0x0F;
        bytes[off + 2 + i * 2 + 1] = (name.charCodeAt(i) >> 4) & 0x0F;
      }
      // checksum for 128 nibbles
      let sum = 0;
      for (let x = 0; x < 128; x++) sum += bytes[off + 2 + x];
      bytes[off + 2 + 128] = (-sum) & 0x7F;
      off += 131;
    }
    bytes[6362] = 0xF7;
    const vs = parseBankDump(bytes);
    expect(vs.length).toBe(48);
    for (let i = 0; i < 48; i++) expect(vs[i].name.trim()).toBe(`Voice ${i}`.padEnd(7, ' ').slice(0, 7).trim());
  });
});

describe('requestVoiceDump', () => {
  it('matches Edisyn bytes', () => {
    const t = new MockMidiTransport();
    requestVoiceDump(t, 2, 3);
    const b = t.getLog()[0].hex.split(' ').map((x: string) => parseInt(x, 16));
    expect(b).toEqual([0xF0, 0x43, 0x75, 0x02, 0x2B, 0x00, 0x00, 0xF7]);
  });
});


describe('splitBankIntoPackets', () => {
  it('splits into 49 packets', () => {
    const bytes = new Uint8Array(6363);
    bytes[0]=0xF0; bytes[6362]=0xF7;
    const pkts = splitBankIntoPackets(bytes);
    expect(pkts.length).toBe(49);
    expect(pkts[0].length).toBe(74);
    for (let i=1;i<48;i++) expect(pkts[i].length).toBe(131);
    expect(pkts[48].length).toBe(132);
    const out = new Uint8Array(6363);
    let off=0;
    for (const p of pkts) { out.set(p, off); off += p.length; }
    expect(Array.from(out)).toEqual(Array.from(bytes));
  });
});
describe('uploadBank', () => {
  it('sends verified 6363-byte bank structure', () => {
    const t = new MockMidiTransport();
    const spy = vi.spyOn(t, 'sendSysEx');
    const voices = [createInitVoice()];
    uploadBank(t, 1, 2, voices, 'BankB');
    expect(spy).toHaveBeenCalled();
    const bytes = spy.mock.calls[0][0] as Uint8Array;
    expect(bytes.length).toBe(0x18DB);
    expect(bytes[3]).toBe(1);
    expect(bytes[6]).toBe(2);
  });
});
