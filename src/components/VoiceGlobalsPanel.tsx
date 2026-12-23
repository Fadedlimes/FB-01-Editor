import type { FB01Voice } from '../midi/fb01Model';

export function VoiceGlobalsPanel({ voice, setVoice }: { voice: FB01Voice; setVoice: (v: FB01Voice) => void }) {
  const upd = (p: any) => setVoice({ ...voice, ...p, rawParams: new Uint8Array(voice.rawParams) });
  return (
    <div className="card">
      <h3 style={{ margin: '0 0 8px' }}>Globals & LFO</h3>
      <div style={{ fontSize: 11 }}>
        Feedback {voice.feedback}
        <input type="range" min={0} max={7} value={voice.feedback} onChange={(e) => upd({ feedback: parseInt(e.target.value) })} className="slider" />
        Transpose {voice.transpose}
        <input type="range" min={-24} max={24} value={voice.transpose} onChange={(e) => upd({ transpose: parseInt(e.target.value) })} className="slider" />
        <label><input type="checkbox" checked={voice.poly} onChange={(e) => upd({ poly: e.target.checked })} /> Poly</label>
        Portamento {voice.portamento}
        <input type="range" min={0} max={127} value={voice.portamento} onChange={(e) => upd({ portamento: parseInt(e.target.value) })} className="slider" />
        PB Range {voice.pitchbendRange}
        <input type="range" min={0} max={12} value={voice.pitchbendRange} onChange={(e) => upd({ pitchbendRange: parseInt(e.target.value) })} className="slider" />
        LFO Wave
        <select value={voice.lfoWave} onChange={(e) => upd({ lfoWave: parseInt(e.target.value) })} style={{ width: '100%' }}>
          {['Saw', 'Square', 'Tri', 'S&H'].map((w, i) => <option key={i} value={i}>{w}</option>)}
        </select>
        LFO Speed {voice.lfoSpeed}
        <input type="range" min={0} max={255} value={voice.lfoSpeed} onChange={(e) => upd({ lfoSpeed: parseInt(e.target.value) })} className="slider" />
        AMD {voice.lfoAmd}
        <input type="range" min={0} max={127} value={voice.lfoAmd} onChange={(e) => upd({ lfoAmd: parseInt(e.target.value) })} className="slider" />
        PMD {voice.lfoPmd}
        <input type="range" min={0} max={127} value={voice.lfoPmd} onChange={(e) => upd({ lfoPmd: parseInt(e.target.value) })} className="slider" />
        <label><input type="checkbox" checked={voice.lfoSync} onChange={(e) => upd({ lfoSync: e.target.checked })} /> Sync</label>
        <label><input type="checkbox" checked={voice.lfoLoad} onChange={(e) => upd({ lfoLoad: e.target.checked })} /> Load</label>
      </div>
    </div>
  );
}
