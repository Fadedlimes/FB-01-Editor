import { useState, useEffect } from 'react';

export function MiniKeyboard({ audioOn, onNoteOn, onNoteOff, onPanic }: { audioOn: boolean; onNoteOn: (n: number) => void; onNoteOff: (n: number) => void; onPanic: () => void }) {
  const [octave, setOctave] = useState(3);
  const [active, setActive] = useState<Set<number>>(new Set());
  const base = 12 * (octave + 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const map: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12 };
      const off = map[e.key.toLowerCase()];
      if (off === undefined) return;
      const note = base + off;
      if (e.type === 'keydown') {
        if (e.repeat) return;
        setActive((s) => new Set(s).add(note));
        onNoteOn(note);
      } else {
        setActive((s) => { const n = new Set(s); n.delete(note); return n; });
        onNoteOff(note);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); };
  }, [base, onNoteOn, onNoteOff]);

  const whiteNotes: number[] = [];
  const blackNotes: number[] = [];
  for (let i = 0; i < 25; i++) {
    const note = base + i;
    if ([1, 3, 6, 8, 10].includes(i % 12)) blackNotes.push(note);
    else whiteNotes.push(note);
  }

  const press = (note: number) => { setActive((s) => new Set(s).add(note)); onNoteOn(note); };
  const release = (note: number) => { setActive((s) => { const n = new Set(s); n.delete(note); return n; }); onNoteOff(note); };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 4, width: '100%' }}>
      <button className="btn" onClick={() => setOctave((o) => Math.max(1, o - 1))}>Oct -</button>
      <button className="btn" onClick={() => setOctave((o) => Math.min(6, o + 1))}>Oct +</button>
      <svg viewBox="0 0 750 68" style={{ flex: 1, minWidth: 560, maxWidth: 780, height: 64 }} preserveAspectRatio="xMidYMid meet">
        {whiteNotes.map((note, idx) => (
          <g key={note}>
            <rect x={idx * 50} y={0} width={50} height={68} fill={active.has(note) ? '#3fd0ba' : '#f1f5f9'} stroke="#94a3b8"
              onMouseDown={() => press(note)} onMouseUp={() => release(note)} onMouseLeave={() => { if (active.has(note)) release(note); }} />
            <text x={idx * 50 + 25} y={58} textAnchor="middle" fontSize={9} fill="#000" pointerEvents="none">{note % 12 === 0 ? `C${Math.floor(note / 12) - 1}` : ''}</text>
          </g>
        ))}
        {blackNotes.map((note) => {
          const i = note - base;
          const whiteIdx = [0, 2, 4, 5, 7, 9, 11].indexOf((i - 1 + 12) % 12) + Math.floor(i / 12) * 7;
          const x = whiteIdx * 50 + 32;
          return <rect key={note} x={x} y={0} width={28} height={44} fill={active.has(note) ? '#b9a6e8' : '#1c1714'} stroke="#000"
            onMouseDown={() => press(note)} onMouseUp={() => release(note)} onMouseLeave={() => { if (active.has(note)) release(note); }} />;
        })}
      </svg>
      <button className="btn btn-danger" onClick={onPanic}>Panic</button>
      <span style={{ fontSize: 11, opacity: 0.6 }}>{audioOn ? 'Audio On' : 'Audio Off'}</span>
    </div>
  );
}
