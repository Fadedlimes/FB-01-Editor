import type { MidiTransport } from './midiTransport';
import { encodeVoiceDump, encodeVoiceParamChange, encodeOperatorParamChange, encodeInstrumentParamChange, encodeConfigParamChange, decodeVoiceDump } from './fb01Codec';
import { encodeBankDump } from './fb01Randomizer';
import type { FB01Voice } from './fb01Model';

export function requestVoiceDump(transport: MidiTransport, sysChannel: number, instrument: number): void {
  // Edisyn requestCurrentDump: F0 43 75 SS (0x28 | instrument) 00 00 F7
  transport.sendSysEx(new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x28 | (instrument & 0x07), 0x00, 0x00, 0xF7]));
}

export function uploadVoice(transport: MidiTransport, sysChannel: number, instrument: number, voice: FB01Voice): void {
  const bytes = encodeVoiceDump(voice, sysChannel);
  // set command byte for instrument voice data if needed: replace byte 4
  const out = new Uint8Array(bytes);
  if (instrument >= 0 && instrument <= 7) out[4] = 0x08 + instrument;
  transport.sendSysEx(out);
}

export function sendVoiceParam(transport: MidiTransport, sysChannel: number, instrument: number, rawParamIdx: number, value: number): void {
  transport.sendSysEx(encodeVoiceParamChange(sysChannel, instrument, rawParamIdx, value));
}

export function sendOperatorParam(transport: MidiTransport, sysChannel: number, instrument: number, opIndex0to3: number, opParamIdx: number, value: number): void {
  transport.sendSysEx(encodeOperatorParamChange(sysChannel, instrument, opIndex0to3, opParamIdx, value));
}

export function sendInstrumentParam(transport: MidiTransport, sysChannel: number, instrument: number, paramIdx: number, value: number): void {
  transport.sendSysEx(encodeInstrumentParamChange(sysChannel, instrument, paramIdx, value));
}

export function sendConfigParam(transport: MidiTransport, sysChannel: number, paramIdx: number, value: number): void {
  transport.sendSysEx(encodeConfigParamChange(sysChannel, paramIdx, value));
}

export function parseIncomingDump(bytes: Uint8Array): FB01Voice | null {
  try {
    return decodeVoiceDump(bytes);
  } catch {
    return null;
  }
}

export function requestBankDump(transport: MidiTransport, sysChannel: number, bank: number): void {
  const b = Math.max(0, Math.min(6, bank));
  transport.sendSysEx(new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x20, 0x00, b, 0xF7]));
}

export function setMemoryProtect(transport: MidiTransport, sysChannel: number, on: boolean): void {
  transport.sendSysEx(new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x10, 0x21, on ? 1 : 0, 0xF7]));
}

export async function uploadBank(transport: MidiTransport, sysChannel: number, bankNumber: number, voices: FB01Voice[], bankName?: string, onProgress?: (current: number, total: number, done: boolean) => void): Promise<void> {
  const bytes = encodeBankDump(voices, { sysChannel, bankNumber, bankName });
  const api = typeof window !== 'undefined' ? (window as any).fb01Api : null;
  if (api?.sendBankPaced) {
    const portName = (transport as any).getSelectedOutputName?.() ?? transport.getSelectedOutputId?.() ?? '';
    if (typeof window !== 'undefined') (window as any).__fb01UploadingBank = true;
    const off = api.onBankProgress ? api.onBankProgress((p: any) => { onProgress?.(p.current, p.total, !!p.done); }) : () => {};
    try {
      await api.sendBankPaced({ portName, bytes: Array.from(bytes), delayMs: 120 });
      onProgress?.(49, 49, true);
    } catch (e) {
      const entry = { ts: Date.now(), dir: 'ERR', desc: `Bank upload failed: ${String(e)}`, hex: '' } as any;
      try { (transport as any).logCb?.(entry); } catch {}
      throw e;
    } finally {
      if (typeof off === 'function') off();
      if (typeof window !== 'undefined') {
        setTimeout(() => { (window as any).__fb01UploadingBank = false; }, 2000);
      }
    }
    await new Promise((r) => setTimeout(r, 300));
  } else {
    transport.sendSysEx(bytes, `Send Bank ${bankNumber} (48 voices)`);
  }
}

export function splitBankIntoPackets(bankBytes: Uint8Array): Uint8Array[] {
  const packets: Uint8Array[] = [];
  packets.push(bankBytes.slice(0, 74));
  for (let i = 0; i < 47; i++) {
    packets.push(bankBytes.slice(74 + i * 131, 74 + (i + 1) * 131));
  }
  packets.push(bankBytes.slice(74 + 47 * 131));
  return packets;
}

export function parseBankDump(bytes: Uint8Array): FB01Voice[] {
  const voices: FB01Voice[] = [];
  // 1) concatenated 139-byte single voice dumps
  let i = 0;
  while (i < bytes.length) {
    while (i < bytes.length && bytes[i] !== 0xF0) i++;
    if (i >= bytes.length) break;
    let j = i;
    while (j < bytes.length && bytes[j] !== 0xF7) j++;
    if (j >= bytes.length) break;
    const chunk = bytes.slice(i, j + 1);
    if (chunk.length === 139) {
      try { voices.push(decodeVoiceDump(chunk)); } catch {}
    }
    i = j + 1;
  }
  if (voices.length > 0) return voices;
  // 2) official 48-voice bank dump: scan for 131-byte blocks (01 00 + 128 nibbles + checksum)
  // Build a 139-byte voice dump from each block.
  // official 48-voice bank dump: start at offset 74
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
      try { voices.push(decodeVoiceDump(dump)); } catch {}
    }
    return voices;
  }
  // fallback: scan for 131-byte blocks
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
      try { voices.push(decodeVoiceDump(dump)); } catch {}
      k += 131;
    } else {
      k++;
    }
  }
  return voices;
}
