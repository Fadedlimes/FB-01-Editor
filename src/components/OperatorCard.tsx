import type { FB01Voice } from '../midi/fb01Model';
import { ALGORITHM_TOPOLOGIES } from '../midi/fb01Model';

const MULS = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const KLS = ['-Lin', '+Lin', '-Exp', '+Exp'];
const DT2 = ['1.00', '1.41', '1.57', '1.73'];

export function OperatorCard({ index, voice, setVoice, color }: { index: number; voice: FB01Voice; setVoice: (v: FB01Voice) => void; color: string }) {
  const op = voice.operators[index];
  const update = (patch: any) => {
    const ops = voice.operators.map((o, i) => (i === index ? { ...o, ...patch } : o));
    setVoice({ ...voice, operators: ops, rawParams: new Uint8Array(voice.rawParams) });
  };
  const toggleEnable = () => {
    const en = [...voice.opEnable];
    en[index] = !en[index];
    setVoice({ ...voice, opEnable: en, rawParams: new Uint8Array(voice.rawParams) });
  };
  const setTL = (level: number) => update({ tl: Math.round(127 - (level / 100) * 127) });
  const levelPct = Math.round(((127 - op.tl) / 127) * 100);
  const sustainPct = Math.round(((15 - op.sl) / 15) * 100);
  const topo = ALGORITHM_TOPOLOGIES[voice.algorithm + 1];
  const isCarrier = topo.carriers.includes(index);
  const pct = (v: number, max: number) => (max > 0 ? Math.round((v / max) * 100) : 0);

  const fader = (label: string, val: number, min: number, max: number, onChange: (v: number) => void, title?: string) => (
    <div className="fader" title={title}>
      <output>{val}</output>
      <div className="fader-slot" style={{ ['--f' as any]: (val - min) / (max - min) }}>
        <i className="groove" />
        <i className="fill" />
        <i className="cap" />
        <input type="range" aria-label={`OP${index + 1} ${label}`} min={min} max={max} value={val} onChange={(e) => onChange(parseInt(e.target.value))} />
      </div>
      <span>{label}</span>
    </div>
  );

  return (
    <div className="card op-card" style={{ ['--op-color' as any]: color, borderLeft: `3px solid ${color}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <strong className="op-name">OP{index + 1}</strong>
        <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: isCarrier ? color : '#120f0d', color: isCarrier ? '#1c1714' : '#b5a692' }}>{isCarrier ? 'CARRIER' : 'MOD'}</span>
        <button className={'btn' + (voice.opEnable[index] ? '' : ' btn-danger')} onClick={toggleEnable} style={{ fontSize: 9, padding: '2px 6px' }}>
          {voice.opEnable[index] ? 'ON' : 'MUTED'}
        </button>
      </div>

      <div className="op-section-title">PITCH</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4, marginBottom: 4 }}>
        <div>
          <label style={{ fontSize: 10 }}>MUL</label>
          <select value={op.mul} onChange={(e) => update({ mul: parseInt(e.target.value) })} style={{ width: '100%', fontSize: 11 }}>
            {MULS.map((m, i) => <option key={i} value={i}>{m}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10 }}>DT2</label>
          <select value={op.dt2} onChange={(e) => update({ dt2: parseInt(e.target.value) })} style={{ width: '100%', fontSize: 11 }}>
            {DT2.map((d, i) => <option key={i} value={i}>{d}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10 }}>Fine</label>
          <select value={op.fine} onChange={(e) => update({ fine: parseInt(e.target.value) })} style={{ width: '100%', fontSize: 11 }}>
            {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
      </div>

      <div className="op-section-title">LEVEL & DYNAMICS</div>
      <div className="bank">
      {fader('Level', levelPct, 0, 100, (v) => setTL(v), `${levelPct}% (TL ${op.tl})`)}
      {fader('Adjust', op.adjust, 0, 15, (v) => update({ adjust: v }))}
      {fader('Vel→Lvl', op.velSensTl, 0, 7, (v) => update({ velSensTl: v }))}
      {fader('KLS Depth', op.klsDepth, 0, 15, (v) => update({ klsDepth: v }))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 3 }}>
        <div>
          <label style={{ fontSize: 10 }}>KLS Curve</label>
          <select value={op.klsType} onChange={(e) => update({ klsType: parseInt(e.target.value) })} style={{ width: '100%', fontSize: 11 }}>
            {KLS.map((k, i) => <option key={i} value={i}>{k}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 10 }}>AM</label>
          <button className="btn" onClick={() => update({ am: !op.am })} style={{ width: '100%', fontSize: 11 }}>{op.am ? 'On' : 'Off'}</button>
        </div>
      </div>

      <div className="op-section-title">ENVELOPE</div>
      <div className="bank">
      {fader('Attack', op.ar, 0, 31, (v) => update({ ar: v }))}
      {fader('Decay 1', op.d1r, 0, 31, (v) => update({ d1r: v }))}
      {fader('Sustain', sustainPct, 0, 100, (v) => update({ sl: Math.round(15 - (v / 100) * 15) }), `${sustainPct}% (SL ${op.sl})`)}
      {fader('Decay 2', op.d2r, 0, 31, (v) => update({ d2r: v }))}
      {fader('Release', op.rr, 0, 15, (v) => update({ rr: v }))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 3 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label style={{ fontSize: 10 }}>Rate Scale</label>
            <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{op.krsDepth}</span>
          </div>
          <input type="range" min={0} max={3} value={op.krsDepth} onChange={(e) => update({ krsDepth: parseInt(e.target.value) })} className="slider" style={{ ['--pct' as any]: pct(op.krsDepth, 3) + '%' }} />
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label style={{ fontSize: 10 }}>Vel→AR</label>
            <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{op.velSensAr}</span>
          </div>
          <input type="range" min={0} max={3} value={op.velSensAr} onChange={(e) => update({ velSensAr: parseInt(e.target.value) })} className="slider" style={{ ['--pct' as any]: pct(op.velSensAr, 3) + '%' }} />
        </div>
      </div>
    </div>
  );
}
