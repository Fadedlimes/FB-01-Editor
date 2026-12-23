import { describe, it, expect } from 'vitest';
import { MockMidiTransport } from '../midiTransport';
import { getLog, clearLog } from '../midiLogStore';

describe('midiLog', () => {
  it('captures sendSysEx', () => {
    clearLog();
    const t = new MockMidiTransport();
    t.sendSysEx(new Uint8Array([0xF0, 0xF7]));
    expect(getLog().length).toBeGreaterThan(0);
  });
  it('captures sendNoteOn', () => {
    clearLog();
    const t = new MockMidiTransport();
    t.sendNoteOn(60);
    expect(getLog().length).toBeGreaterThan(0);
  });
  it('auto-selects ports', async () => {
    const t = new MockMidiTransport();
    const ports = await t.listPorts();
    expect(ports.outputs.length).toBeGreaterThan(0);
  });
});
