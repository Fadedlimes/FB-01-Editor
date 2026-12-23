import { ALGORITHM_TOPOLOGIES } from '../midi/fb01Model';
import type { FB01Voice } from '../midi/fb01Model';
import { ALGO_LAYOUTS } from '../dsp/algoLayouts';

const COLORS = ['#3fd0ba', '#e8709c', '#e8b84a', '#b9a6e8'];

function AlgoThumb({ n, active, onClick }: { n: number; active: boolean; onClick: () => void }) {
  const L = ALGO_LAYOUTS[n];
  return (
    <svg width={44} height={36} viewBox="0 0 380 202" onClick={onClick} style={{ cursor: "pointer", border: active ? "2px solid #3fd0ba" : "1px solid #374151", borderRadius: 4, margin: 2, background: "#1c1714" }}>
      {L.conns.map((c, i) => {
        const a = L.nodes.find((x) => x.id === c.from)!;
        const b = L.nodes.find((x) => x.id === c.to)!;
        const midY = (a.y + a.h + b.y) / 2;
        return <path key={i} d={`M ${a.x + a.w / 2} ${a.y + a.h} V ${midY} H ${b.x + b.w / 2} V ${b.y}`} fill="none" stroke="#64748b" strokeWidth={12} />;
      })}
      {L.nodes.map((nd) => (
        <rect key={nd.id} x={nd.x} y={nd.y} width={nd.w} height={nd.h} fill="#4a2420" stroke={COLORS[nd.id]} strokeWidth={12} rx={16} />
      ))}
    </svg>
  );
}

export function AlgorithmDiagram({ voice, setVoice }: { voice: FB01Voice; setVoice: (v: FB01Voice) => void }) {
  const topo = ALGORITHM_TOPOLOGIES[voice.algorithm + 1];
  const L = ALGO_LAYOUTS[voice.algorithm + 1];
  const fb = voice.feedback;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((a) => (
          <AlgoThumb key={a} n={a} active={voice.algorithm === a - 1} onClick={() => setVoice({ ...voice, algorithm: a - 1, rawParams: new Uint8Array(voice.rawParams) })} />
        ))}
      </div>
      <svg viewBox="0 0 380 202" width="100%" style={{ flex: 1, minHeight: 0 }} preserveAspectRatio="xMidYMid meet">
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L6,3 z" fill="#94a3b8" />
          </marker>
        </defs>
        {L.conns.map((c, idx) => {
          const a = L.nodes.find((x) => x.id === c.from)!;
          const b = L.nodes.find((x) => x.id === c.to)!;
          const midY = (a.y + a.h + b.y) / 2;
          const x1 = a.x + a.w / 2;
          const y1 = a.y + a.h;
          const x2 = b.x + b.w / 2;
          const y2 = b.y;
          return <path key={idx} d={`M ${x1} ${y1} V ${midY} H ${x2} V ${y2 - 2}`} fill="none" stroke="#94a3b8" strokeWidth={1.5} markerEnd="url(#arrow)" />;
        })}
        {L.nodes.map((nd) => {
          const isCarrier = topo.carriers.includes(nd.id);
          const muted = !voice.opEnable[nd.id];
          const color = COLORS[nd.id];
          return (
            <g key={nd.id} opacity={muted ? 0.48 : 1}>
              <rect x={nd.x} y={nd.y} width={nd.w} height={nd.h} rx={4} fill="#4a2420" stroke={color} strokeWidth={2} strokeDasharray={muted ? '4,3' : ''} />
              <text x={nd.x + nd.w / 2} y={nd.y + 14} textAnchor="middle" fill="#f8fafc" fontSize={11} fontWeight="bold">OP{nd.id + 1}</text>
              <text x={nd.x + nd.w / 2} y={nd.y + 26} textAnchor="middle" fill="#94a3b8" fontSize={9}>{isCarrier ? 'CAR' : 'MOD'}{muted ? ' · MUTED' : ''}</text>
            </g>
          );
        })}
        {/* feedback loop on OP4 */}
        {(() => {
          const nd = L.nodes.find((x) => x.id === 3)!;
          const x = nd.x + nd.w;
          return (
            <g>
              <path d={`M ${x} ${nd.y + 6} C ${x + 24} ${nd.y + 6}, ${x + 24} ${nd.y + nd.h - 6}, ${x} ${nd.y + nd.h - 6}`} fill="none" stroke={COLORS[3]} strokeWidth={1 + fb * 0.7} />
              <text x={x + 26} y={nd.y + nd.h / 2 + 3} fill={COLORS[3]} fontSize={9} fontWeight="bold">FB {fb}</text>
            </g>
          );
        })()}
        {/* OUT bus */}
        <line x1={20} y1={178} x2={360} y2={178} stroke="#e2e8f0" strokeWidth={2} />
        <text x={190} y={188} textAnchor="middle" fill="#e2e8f0" fontSize={11} fontWeight="bold">OUT</text>
        {topo.carriers.map((c) => {
          const nd = L.nodes.find((x) => x.id === c)!;
          return <line key={c} x1={nd.x + nd.w / 2} y1={nd.y + nd.h} x2={nd.x + nd.w / 2} y2={178} stroke="#e2e8f0" strokeWidth={1.5} />;
        })}
      </svg>
    </div>
  );
}
