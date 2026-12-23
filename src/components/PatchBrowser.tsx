import { useState } from 'react';

export function PatchBrowser({ patches, onLoad, onOpenFiles, onOpenFolder, onSave, onRandomBank, onExportBank, activeName }: { patches: any[]; onLoad: (p: any) => void; onOpenFiles: () => void; onOpenFolder: () => void; onSave: () => void; onRandomBank: () => void; onExportBank: () => void; activeName: string }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('loaded');
  const [algoFilter, setAlgoFilter] = useState('all');

  let filtered = patches.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  if (algoFilter !== 'all') {
    const n = parseInt(algoFilter.replace('a', ''));
    filtered = filtered.filter((p) => p.algorithm === n - 1);
  }
  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'nameAZ') return a.name.localeCompare(b.name);
    if (sort === 'nameZA') return b.name.localeCompare(a.name);
    if (sort === 'algo') return (a.algorithm ?? 0) - (b.algorithm ?? 0);
    return 0;
  });

  return (
    <div className="sidebar">
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={onOpenFiles}>+ Open .syx</button>
        <button className="btn" onClick={onOpenFolder}>Open Folder</button>
        <button className="btn" onClick={onSave}>Save .syx</button>
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={onRandomBank}>Random Bank (48)</button>
        <button className="btn" onClick={onExportBank}>Export Bank .syx</button>
      </div>
      <input className="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
      <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
        <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ fontSize: 11 }}>
          <option value="loaded">Loaded Order</option>
          <option value="nameAZ">Name A→Z</option>
          <option value="nameZA">Name Z→A</option>
          <option value="algo">Algorithm 1–8</option>
        </select>
        <select value={algoFilter} onChange={(e) => setAlgoFilter(e.target.value)} style={{ fontSize: 11 }}>
          <option value="all">All</option>
          {[1,2,3,4,5,6,7,8].map((a) => <option key={a} value={'a' + a}>A{a}</option>)}
        </select>
        <button className="btn" onClick={() => setQ('')}>Clear</button>
      </div>
      <div style={{ marginTop: 8, fontSize: 12, opacity: 0.7 }}>{sorted.length} patches</div>
      <div style={{ marginTop: 8, maxHeight: '60vh', overflow: 'auto' }}>
        {sorted.map((p, i) => (
          <div key={i} onClick={() => onLoad(p)} style={{ padding: 4, cursor: 'pointer', borderBottom: '1px solid #4a2420', fontSize: 12, background: p.name === activeName ? '#2fb5a044' : 'transparent', display: 'flex', justifyContent: 'space-between' }}>
            <span>{p.name}</span>
            <span style={{ fontSize: 10, opacity: 0.6 }}>{p.algorithm !== undefined ? `A${p.algorithm + 1}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
