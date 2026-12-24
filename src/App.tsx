import { useState, useEffect, useCallback } from 'react';
import { WebMidiTransport, MockMidiTransport } from './midi/midiTransport';
import { FMAudioSynth } from './dsp/fmAudioSynth';
import { ThrottledSysExQueue } from './midi/sysexQueue';
import { parseIncomingDump, parseBankDump, uploadBank } from './midi/fb01Session';
import { decodeVoiceDump, encodeVoiceDump } from './midi/fb01Codec';
import { getLog } from './midi/midiLogStore';
import '@fontsource/michroma/400.css';
import './styles/studio.css';
import { createInitVoice, extractVoicesFromBytes } from './midi/fb01Codec';
import { generateRandomBank, encodeBankDump, generateRandomVoice } from './midi/fb01Randomizer';
import type { FB01Voice } from './midi/fb01Model';
import { MidiToolbar } from './components/MidiToolbar';
import { PatchBrowser } from './components/PatchBrowser';
import { WaveformPreview } from './components/WaveformPreview';
import { AlgorithmDiagram } from './components/AlgorithmDiagram';
import { EnvelopeOverlay } from './components/EnvelopeOverlay';
import { OperatorCard } from './components/OperatorCard';
import { VoiceGlobalsPanel } from './components/VoiceGlobalsPanel';
import { MiniKeyboard } from './components/MiniKeyboard';
import { MidiLogDrawer } from './components/MidiLogDrawer';

const OP_COLORS = ['#3fd0ba', '#e8709c', '#e8b84a', '#b9a6e8'];

export default function App() {
  const [voice, setVoice] = useState<FB01Voice>(() => createInitVoice());
  const [activePatchId, setActivePatchId] = useState<string | null>(null);
  const [patches, setPatches] = useState<any[]>([]);
  const [autoSync, setAutoSync] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [sysChannel, setSysChannel] = useState(0);
  const [instrument, setInstrument] = useState(0);
  const [modified, setModified] = useState(false);
  const [tab, setTab] = useState('env');
  const [transport] = useState(() => (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator) ? new WebMidiTransport() : new MockMidiTransport());
  const [audioSynth] = useState(() => new FMAudioSynth());
  const [queue] = useState(() => new ThrottledSysExQueue((m) => transport.sendSysEx(m.bytes, m.dedupKey), 12));
  const [prevVoice, setPrevVoice] = useState<FB01Voice | null>(null);
  useEffect(() => { (window as any).__transport = transport; (window as any).__getLog = getLog; transport.listPorts().catch(() => {}); }, [transport]);

  const updateVoice = useCallback((v: FB01Voice) => { setVoice(v); setModified(true); }, []);

  useEffect(() => { audioSynth.setVoice(voice); }, [audioSynth, voice]);

  useEffect(() => {
    if ((window as any).__fb01UploadingBank) return;
    if (!autoSync || !prevVoice) { setPrevVoice(voice); return; }
    // diff raw params
    // compute true raw params via encodeVoiceDump
    const enc = encodeVoiceDump(voice, sysChannel);
    const prevEnc = encodeVoiceDump(prevVoice, sysChannel);
    const curParams: number[] = [];
    const prevParams: number[] = [];
    for (let i = 0; i < 64; i++) {
      curParams[i] = (enc[9 + i * 2] & 0x0F) | ((enc[9 + i * 2 + 1] & 0x0F) << 4);
      prevParams[i] = (prevEnc[9 + i * 2] & 0x0F) | ((prevEnc[9 + i * 2 + 1] & 0x0F) << 4);
    }
    for (let i = 0; i < 64; i++) {
      if (curParams[i] !== prevParams[i]) {
        const v = curParams[i] & 0xFF;
        const packet = new Uint8Array([0xF0, 0x43, 0x75, sysChannel & 0x0F, 0x18 + instrument, (i & 0x3F) + 0x40, v & 0x0F, (v >> 4) & 0x0F, 0xF7]);
        queue.push(`inst${instrument}:param${i}`, packet, 12);
      }
    }
    setPrevVoice(voice);
  }, [voice, autoSync, prevVoice, sysChannel, instrument, queue]);

  useEffect(() => {
    if (!audioOn) return;
    audioSynth.init().then(() => { audioSynth.setVoice(voice); });
  }, [audioOn]);

  useEffect(() => {
    transport.onMidiMessage((bytes: Uint8Array) => {
      if (bytes.length === 139) {
        const v = parseIncomingDump(bytes);
        if (v) { setVoice(v); setModified(false); }
      } else {
        const vs = parseBankDump(bytes);
        if (vs.length) { setPatches((prev) => [...prev, ...vs.map((v, i) => ({ id: `bank-${Date.now()}-${i}`, name: v.name.trim() || `Voice ${i}`, bytes: encodeVoiceDump(v, sysChannel) }))]); }
      }
    });
  }, [transport]);

  const loadFiles = useCallback((files: any[]) => {
    const all: any[] = [];
    for (const f of files) {
      const voices = extractVoicesFromBytes(new Uint8Array(f.bytes));
      for (const v of voices) all.push({ id: `patch-${Date.now()}-${all.length}`, name: v.name, bytes: v.bytes });
    }
    if (all.length) setPatches((prev) => [...prev, ...all]);
  }, []);

  useEffect(() => {
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer?.files || []);
      const readers = files.map((f) => f.arrayBuffer().then((b) => ({ name: f.name, bytes: new Uint8Array(b) })));
      Promise.all(readers).then(loadFiles);
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragover', onDragOver);
    return () => { window.removeEventListener('drop', onDrop); window.removeEventListener('dragover', onDragOver); };
  }, [loadFiles]);

  const loadPatch = useCallback((p: any) => {
    try {
      const v = decodeVoiceDump(new Uint8Array(p.bytes));
      setVoice(v);
      setModified(false);
      if (p?.id) setActivePatchId(p.id);
    } catch {}
  }, []);

  const handleOpenFiles = async () => {
    const api = (window as any).fb01Api;
    if (api) {
      const res = await api.openSyxFiles();
      if (res) loadFiles(res);
    } else {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.syx'; inp.multiple = true;
      inp.onchange = async () => {
        const files = Array.from(inp.files || []);
        const readers = files.map((f) => f.arrayBuffer().then((b) => ({ name: f.name, bytes: new Uint8Array(b) })));
        const r = await Promise.all(readers);
        loadFiles(r);
      };
      inp.click();
    }
  };

  const handleOpenFolder = async () => {
    const api = (window as any).fb01Api;
    if (api) {
      const res = await api.openSyxFolder();
      if (res) loadFiles(res);
    }
  };

  const handleSave = async () => {
    const api = (window as any).fb01Api;
    const { encodeVoiceDump } = await import('./midi/fb01Codec');
    const bytes = encodeVoiceDump(voice, sysChannel);
    if (api) await api.saveSyxFile(voice.name.trim() + '.syx', bytes);
    else {
      const blob = new Blob([bytes as any], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = voice.name.trim() + '.syx'; a.click();
    }
  };

  const handleRandomBank = () => {
    const voices = generateRandomBank();
    const patches = voices.map((v, i) => ({ id: `rand-${Date.now()}-${i}`, name: v.name.trim() || `Random ${i}`, bytes: encodeVoiceDump(v, sysChannel), algorithm: v.algorithm }));
    setPatches((prev) => [...prev, ...patches]);
  };

  const handleExportBank = async (selected: any[], bankName: string) => {
    const api = (window as any).fb01Api;
    const voices = selected.map((p: any) => { try { return decodeVoiceDump(new Uint8Array(p.bytes)); } catch { return createInitVoice(); } });
    const bytes = encodeBankDump(voices, { sysChannel, bankNumber: 0, bankName });
    if (api) await api.saveSyxFile((bankName || 'bank') + '.syx', bytes);
    else {
      const blob = new Blob([bytes as any], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = (bankName || 'bank') + '.syx'; a.click();
    }
  };

  const handleSendBank = async (bankNumber: number, selected: any[], bankName: string, onProgress?: (current: number, total: number, done: boolean) => void) => {
    const voices = selected.map((p: any) => { try { return decodeVoiceDump(new Uint8Array(p.bytes)); } catch { return createInitVoice(); } });
    await uploadBank(transport, sysChannel, bankNumber, voices, bankName, onProgress);
  };

  return (
    <div className="studio">
      <MidiToolbar
        voice={voice} setVoice={updateVoice} patches={patches}
        autoSync={autoSync} setAutoSync={setAutoSync}
        audioOn={audioOn} setAudioOn={setAudioOn}
        sysChannel={sysChannel} setSysChannel={setSysChannel}
        instrument={instrument} setInstrument={setInstrument}
        modified={modified} setModified={setModified}
        logOpen={logOpen} setLogOpen={setLogOpen}
        loadPatch={loadPatch}
        onOpenFiles={handleOpenFiles}
        onOpenFolder={handleOpenFolder}
        transport={transport}
        onRandomPatch={() => { setVoice(generateRandomVoice()); setModified(true); }}
      />
      <PatchBrowser patches={patches} onLoad={loadPatch} onOpenFiles={handleOpenFiles} onOpenFolder={handleOpenFolder} onSave={handleSave} onRandomBank={handleRandomBank} onExportBank={handleExportBank} onSendBank={handleSendBank} activeId={activePatchId} />
      <div className="main">
        <div className="topband">
          <WaveformPreview voice={voice} />
          <AlgorithmDiagram voice={voice} setVoice={updateVoice} />
          <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            <div style={{ display: 'flex', gap: 4, marginBottom: 4, flexShrink: 0 }}>
              <button className={"btn" + (tab === "env" ? " btn-active" : "")} onClick={() => setTab('env')}>Envelopes</button>
              <button className={"btn" + (tab === "glo" ? " btn-active" : "")} onClick={() => setTab('glo')}>Globals & LFO</button>
            </div>
            {tab === 'env' ? <EnvelopeOverlay voice={voice} /> : <VoiceGlobalsPanel voice={voice} setVoice={updateVoice} />}
          </div>
        </div>
        <div className="midband">
          {voice.operators.map((_op, i) => (
            <OperatorCard key={i} index={i} voice={voice} setVoice={updateVoice} color={OP_COLORS[i]} />
          ))}
        </div>
        <div className="bottomband">
          <MiniKeyboard audioOn={audioOn} onNoteOn={(n) => { transport.sendNoteOn(n); if (audioOn) { audioSynth.noteOn(n); } }} onNoteOff={(n) => { transport.sendNoteOff(n); if (audioOn) { audioSynth.noteOff(); } }} onPanic={() => { transport.panic(); if (audioOn) audioSynth.panic(); }} />
        </div>
      </div>
      {logOpen && <MidiLogDrawer />}
    </div>
  );
}
