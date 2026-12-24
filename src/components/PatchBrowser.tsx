import { useState } from 'react';

type Patch = any;

export function PatchBrowser({ patches, onLoad, onOpenFiles, onOpenFolder, onSave, onRandomBank, onExportBank, onSendBank, activeId }: {
  patches: Patch[];
  onLoad: (p: Patch) => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onSave: () => void;
  onRandomBank: () => void;
  onExportBank: (selected: Patch[], bankName: string) => void;
  onSendBank: (bankNumber: number, selected: Patch[], bankName: string, onProgress?: (current: number, total: number, done: boolean) => void) => void;
  activeId?: string | null;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('loaded');
  const [algoFilter, setAlgoFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bankName, setBankName] = useState('UserBnk');
  const [lastIdx, setLastIdx] = useState<number | null>(null);
  const [status, setStatus] = useState('');

  const keyed = patches.map((p, i) => ({ ...p, _key: p.id ?? `${p.name}-${i}` }));

  let filtered = keyed.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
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

  const selectedPatches = keyed.filter((p) => selected.has(p._key));
  const count = selectedPatches.length;

  const toggleKey = (key: string, idx: number, shift: boolean) => {
    if (shift && lastIdx !== null) {
      const [a, b] = [lastIdx, idx].sort((x, y) => x - y);
      setSelected((prev) => {
        const next = new Set(prev);
        for (let k = a; k <= b; k++) {
          const pk = sorted[k]?._key;
          if (pk !== undefined) next.add(pk);
        }
        return next;
      });
    } else {
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      });
    }
    setLastIdx(idx);
  };

  const selFirst48 = () => {
    setSelected(new Set(sorted.slice(0, 48).map((p) => p._key)));
    setLastIdx(null);
  };
  const selNone = () => setSelected(new Set());

  const canExport = count > 0 && count <= 48;

  const doExport = () => {
    if (count === 0) { setStatus('Select 1–48 patches first (or click Sel First 48)'); return; }
    if (count > 48) { setStatus('Max 48 patches per FB-01 bank'); return; }
    setStatus('');
    onExportBank(selectedPatches, bankName);
  };

  const doSend = (bn: number) => {
    if (count === 0) { setStatus('Select 1–48 patches first (or click Sel First 48)'); return; }
    if (count > 48) { setStatus('Max 48 patches per FB-01 bank'); return; }
    const ok = window.confirm(`Overwrite FB-01 User Bank ${bn === 1 ? 'A' : 'B'} (Bank ${bn}) with ${count} selected patches (+ ${48 - count} Init padding)? Make sure Memory Protect is OFF.`);
    if (!ok) return;
    setStatus('Sending Bank... (~2s)');
    onSendBank(bn, selectedPatches, bankName, (cur, total, done) => {
      if (done) setStatus(`Bank ${bn} (${bn === 1 ? 'A' : 'B'}) transfer complete!`);
      else setStatus(`Sending Bank ${bn} (${bn === 1 ? 'A' : 'B'}): ${cur} / ${total}...`);
    });
    setTimeout(() => setStatus(''), 2000);
  };

  const countColor = count === 0 ? '#94a3b8' : count > 48 ? '#f59e0b' : '#22d3ee';

  return (
    <div className="sidebar">
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={onOpenFiles}>+ Open .syx</button>
        <button className="btn" onClick={onOpenFolder}>Open Folder</button>
        <button className="btn" onClick={onSave}>Save .syx</button>
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={onRandomBank}>Random Bank (48)</button>
        <button className="btn" onClick={doExport} disabled={!canExport}>Export Bank .syx</button>
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: countColor, fontWeight: 600 }}>Selected: {count} / 48</span>
        <button className="btn" onClick={selFirst48}>Sel First 48</button>
        <button className="btn" onClick={selNone}>Sel None</button>
        <input value={bankName} onChange={(e) => setBankName(e.target.value)} style={{ fontSize: 11, width: 80 }} placeholder="Bank Name" />
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => doSend(1)} disabled={!canExport}>Send Bank 1 (A)</button>
        <button className="btn" onClick={() => doSend(2)} disabled={!canExport}>Send Bank 2 (B)</button>
      </div>
      {status && <div style={{ fontSize: 11, marginBottom: 8, color: '#fbbf24' }}>{status}</div>}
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
          <div key={p._key} style={{ padding: 4, cursor: 'pointer', borderBottom: '1px solid #4a2420', fontSize: 12, background: p.id === activeId ? '#2fb5a044' : 'transparent', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <input type="checkbox" checked={selected.has(p._key)} onChange={(e) => toggleKey(p._key, i, (e.nativeEvent as any).shiftKey)} onClick={(e) => e.stopPropagation()} style={{ marginRight: 6 }} />
            <span onClick={() => onLoad(p)} style={{ flex: 1 }}>{p.name}</span>
            <span style={{ fontSize: 10, opacity: 0.6 }}>{p.algorithm !== undefined ? `A${p.algorithm + 1}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}