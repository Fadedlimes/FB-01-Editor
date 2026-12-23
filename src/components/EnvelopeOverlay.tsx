import type { FB01Voice } from '../midi/fb01Model';

export function EnvelopeOverlay({ voice }: { voice: FB01Voice }) {
  const colors = ['#3fd0ba', '#e8709c', '#e8b84a', '#b9a6e8'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%' }}>
      <div style={{ position: "relative", flex: 1, minHeight: 120, width: "100%" }}>
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} viewBox="0 0 400 160" preserveAspectRatio="none">
          <line x1={8} y1={20} x2={392} y2={20} stroke="#4a2420" strokeWidth={1} />
          <line x1={8} y1={81} x2={392} y2={81} stroke="#4a2420" strokeWidth={1} strokeDasharray="4,4" />
          <line x1={8} y1={142} x2={392} y2={142} stroke="#4a2420" strokeWidth={1} />
          <text x={2} y={23} fontSize={8} fill="#64748b">100%</text>
          <text x={2} y={84} fontSize={8} fill="#64748b">50%</text>
          <text x={2} y={145} fontSize={8} fill="#64748b">0%</text>
          {voice.operators.map((op, i) => {
            const arTime = (32 - op.ar) / 32 * 0.5 + 0.001;
            const d1Time = (32 - op.d1r) / 32 * 1.0 + 0.001;
            const d2Time = (32 - op.d2r) / 32 * 2.0 + 0.1;
            const rrTime = (16 - op.rr) / 16 * 1.0 + 0.001;
            const sustainY = 20 + (op.sl / 15) * (142 - 20);
            const scale = 392 - 8;
            const arX = 8 + arTime * scale * 0.3;
            const d1X = arX + d1Time * scale * 0.3;
            const d2X = d1X + d2Time * scale * 0.2;
            const d2EndY = op.d2r === 0 ? sustainY : sustainY + (142 - sustainY) * 0.5;
            const rrX = Math.min(d2X + rrTime * scale * 0.2, 390);
            const pts = `8,142 ${arX},20 ${d1X},${sustainY} ${d2X},${d2EndY} ${rrX},142`;
            return <polyline key={i} points={pts} fill="none" stroke={colors[i]} strokeWidth={2} strokeDasharray={voice.opEnable[i] ? '' : '4,4'} />;
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', fontSize: 10, padding: '2px 4px', flexShrink: 0 }}>
        {colors.map((c, i) => <span key={i} style={{ color: c }}>OP{i + 1}</span>)}
      </div>
    </div>
  );
}
