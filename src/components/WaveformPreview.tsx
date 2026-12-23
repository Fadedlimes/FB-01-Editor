import { useRef, useEffect, useState } from 'react';
import { renderPhaseLockedPreview, renderTimePreview, computeHarmonicSpectrum } from '../dsp/fmEngine';
import type { FB01Voice } from '../midi/fb01Model';

export function WaveformPreview({ voice }: { voice: FB01Voice }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);
  const [evalTime, setEvalTime] = useState(0.1);

  useEffect(() => {
    const wrap = wrapRef.current;
    const c = canvasRef.current;
    if (!wrap || !c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#2a0806';
      ctx.fillRect(0, 0, w, h);
      const centerY = h * 0.5;
      const amp = h * 0.42;

      // grid
      ctx.strokeStyle = '#4a2420';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, centerY); ctx.lineTo(w, centerY); ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, centerY - amp * 0.5); ctx.lineTo(w, centerY - amp * 0.5);
      ctx.moveTo(0, centerY + amp * 0.5); ctx.lineTo(w, centerY + amp * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      if (tab === 0) {
        const r = renderPhaseLockedPreview(voice, { sampleCount: 512, evalTimeSec: evalTime });
        ctx.strokeStyle = '#ff6a55';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < r.summed.length; i++) {
          const x = (i / r.summed.length) * w;
          const sample = Math.max(-1, Math.min(1, r.summed[i]));
          const y = centerY - sample * amp;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (tab === 1) {
        const r = renderTimePreview(voice, { sampleRate: 4000, duration: 0.5, gateDuration: 0.25 });
        ctx.strokeStyle = '#e8709c';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < r.raw.length; i++) {
          const x = (i / r.raw.length) * w;
          const sample = Math.max(-1, Math.min(1, r.raw[i]));
          const y = centerY - sample * amp;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        const r = renderPhaseLockedPreview(voice, { sampleCount: 512 });
        const s = computeHarmonicSpectrum(r.summed);
        const bw = w / s.length;
        ctx.fillStyle = '#e8b84a';
        for (let i = 0; i < s.length; i++) {
          const hh = s[i] * (h * 0.9);
          ctx.fillRect(i * bw, h - hh, bw - 1, hh);
        }
      }
    };

    draw();
    const ro = new ResizeObserver(() => draw());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [voice, tab, evalTime]);

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexShrink: 0, flexWrap: 'wrap' }}>
        {['Oscilloscope', 'Time Evolution', 'Spectrum'].map((t, i) => (
          <button key={i} className={'btn' + (tab === i ? ' btn-active' : '')} onClick={() => setTab(i)}>{t}</button>
        ))}
        <span style={{ fontSize: 12 }}>Env Slice</span>
        <button className="btn" onClick={() => setEvalTime(0.05)}>Atk</button>
        <button className="btn" onClick={() => setEvalTime(0.3)}>Dec</button>
        <button className="btn" onClick={() => setEvalTime(0.8)}>Sus</button>
        <input type="range" min={0} max={1.5} step={0.01} value={evalTime} onChange={(e) => setEvalTime(parseFloat(e.target.value))} style={{ flex: 1 }} />
        <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', minWidth: 48 }}>{evalTime.toFixed(2)}s</span>
      </div>
      <div ref={wrapRef} style={{ position: 'relative', flex: 1, minHeight: 0, width: '100%' }}>
        <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', background: '#2a0806', borderRadius: 4 }} />
      </div>
    </div>
  );
}
