import { useState, useEffect } from 'react';
import { requestVoiceDump, requestBankDump, setMemoryProtect, uploadVoice } from '../midi/fb01Session';
import { generateRandomVoice } from '../midi/fb01Randomizer';

export function MidiToolbar(props: any) {
  const { voice, setVoice, modified, autoSync, setAutoSync, audioOn, setAudioOn, sysChannel, setSysChannel, instrument, setInstrument, logOpen, setLogOpen, transport } = props;
  const [outputs, setOutputs] = useState<any[]>([]);
  const [inputs, setInputs] = useState<any[]>([]);
  const [outId, setOutId] = useState<string>('');
  const [inId, setInId] = useState<string>('');
  const [thruId, setThruId] = useState<string>('');
  const [txFlash, setTxFlash] = useState(false);
  const [rxFlash, setRxFlash] = useState(false);
  const [lastMidi, setLastMidi] = useState('—');

  const refresh = async () => {
    if (!transport) return;
    try {
      const ports = await transport.listPorts();
      setOutputs(ports.outputs);
      setInputs(ports.inputs);
      setOutId(transport.getSelectedOutputId?.() || '');
      setInId(transport.getSelectedInputId?.() || '');
      setThruId(transport.getSelectedThruInputId?.() || '');
    } catch {
      setOutputs([]); setInputs([]);
    }
  };

  useEffect(() => { refresh(); }, [transport]);

  const flash = (setter: (b: boolean) => void) => { setter(true); setTimeout(() => setter(false), 150); };

  // subscribe to log for flash + last midi
  useEffect(() => {
    const unsub = (transport as any)?.onTxLog?.((e: any) => {
      if (e.dir === 'TX') { flash(setTxFlash); setLastMidi(e.desc); }
      if (e.dir === 'RX') { flash(setRxFlash); setLastMidi(e.desc); }
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [transport]);

  return (
    <div className="header">
      <div className="tool-row">
      <span className="brand">FB-01 EDITOR</span>
      <input className="patch-lcd" aria-label="Patch name" value={voice.name} onChange={(e) => setVoice({ ...voice, name: e.target.value, rawParams: new Uint8Array(voice.rawParams) })} style={{ width: 180 }} />
      {modified && <span style={{ color: '#f87171' }}>*</span>}
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <span style={{ fontSize: 11 }}>MIDI Out</span>
        <select value={outId} onChange={(e) => { transport?.selectOutput(e.target.value); setOutId(e.target.value); }} style={{ maxWidth: 160 }}>
          <option value="">None</option>
          {outputs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span style={{ fontSize: 11 }}>MIDI In</span>
        <select value={inId} onChange={(e) => { transport?.selectInput(e.target.value); setInId(e.target.value); }} style={{ maxWidth: 160 }}>
          <option value="">None</option>
          {inputs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span style={{ fontSize: 11 }}>Thru In</span>
        <select value={thruId} onChange={(e) => { transport?.selectThruInput(e.target.value); setThruId(e.target.value); }} style={{ maxWidth: 140 }}>
          <option value="">None</option>
          {inputs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn" onClick={refresh}>Refresh</button>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: outId ? '#22c55e' : '#4b5563', display: 'inline-block' }} />
      </div>

      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <span style={{ fontSize: 11 }}>Sys Ch</span>
        <select value={sysChannel} onChange={(e) => setSysChannel(parseInt(e.target.value))}>
          {Array.from({ length: 16 }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
        </select>
        <span style={{ fontSize: 11 }}>Inst</span>
        <select value={instrument} onChange={(e) => setInstrument(parseInt(e.target.value))}>
          {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
        </select>
        </div>
      </div>

      <div className="tool-row">
        <button className="btn" onClick={() => { if (transport) uploadVoice(transport, sysChannel, instrument, voice); flash(setTxFlash); setLastMidi('TX Send Voice'); }}>Send</button>
        <button className="btn" onClick={() => { if (transport) requestVoiceDump(transport, sysChannel, instrument); flash(setTxFlash); setLastMidi('TX Fetch Voice'); }}>Fetch</button>
        <span className="sep" />
        <button className="btn" onClick={() => { if (transport) requestBankDump(transport, sysChannel, 1); flash(setTxFlash); setLastMidi('TX Fetch Bank 1'); }}>Fetch Bank 1</button>
        <button className="btn" onClick={() => { if (transport) requestBankDump(transport, sysChannel, 2); flash(setTxFlash); setLastMidi('TX Fetch Bank 2'); }}>Fetch Bank 2</button>
        <span className="sep" />
        <button className="btn" onClick={() => { if (transport) setMemoryProtect(transport, sysChannel, false); flash(setTxFlash); setLastMidi('TX Protect Off'); }}>Protect Off</button>
        <button className="btn" onClick={() => { const v = generateRandomVoice(); setVoice(v); flash(setTxFlash); setLastMidi('Random Patch'); }}>Random Patch</button>
        <label style={{ fontSize: 11 }}><input type="checkbox" checked={autoSync} onChange={(e) => setAutoSync(e.target.checked)} /> Auto-Sync</label>
        <button className="btn" onClick={() => setAudioOn(!audioOn)}>{audioOn ? 'Audio On' : 'Audio Off'}</button>
        <div className="tool-end">
        <span style={{ width: 12, height: 12, borderRadius: '50%', background: txFlash ? '#3fd0ba' : '#4a2420', boxShadow: txFlash ? '0 0 8px #3fd0ba' : 'none' }} />
        <span style={{ width: 12, height: 12, borderRadius: '50%', background: rxFlash ? '#b9a6e8' : '#4a2420', boxShadow: rxFlash ? '0 0 8px #b9a6e8' : 'none' }} />
        <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', minWidth: 120 }}>Last: {lastMidi}</span>
        <button className="btn" onClick={() => setLogOpen(!logOpen)}>MIDI Log</button>
        </div>
      </div>
    </div>
  );
}
