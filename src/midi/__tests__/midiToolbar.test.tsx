/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { MidiToolbar } from '../../components/MidiToolbar';
import { MockMidiTransport } from '../midiTransport';
import { createInitVoice } from '../fb01Codec';

describe('MidiToolbar', () => {
  it('Send triggers transport.sendSysEx with 139-byte dump', () => {
    const transport = new MockMidiTransport();
    const spy = vi.spyOn(transport, 'sendSysEx');
    const voice = createInitVoice();
    const setVoice = vi.fn();
    render(<MidiToolbar voice={voice} setVoice={setVoice} modified={false} autoSync={false} setAutoSync={vi.fn()} audioOn={false} setAudioOn={vi.fn()} sysChannel={0} setSysChannel={vi.fn()} instrument={0} setInstrument={vi.fn()} logOpen={false} setLogOpen={vi.fn()} onOpenFiles={vi.fn()} onOpenFolder={vi.fn()} transport={transport} />);
    const sendBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Send')!;
    fireEvent.click(sendBtn);
    expect(spy).toHaveBeenCalled();
    expect(spy.mock.calls[0][0].length).toBe(139);
  });
});
