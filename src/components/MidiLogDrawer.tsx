import { useEffect, useState } from 'react';
import { subscribe, type LogEntry } from '../midi/midiLogStore';

export function MidiLogDrawer() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  useEffect(() => subscribe(setEntries), []);
  return (
    <div className="card" style={{ position: 'fixed', bottom: 0, left: 220, right: 0, height: 180, overflow: 'auto', zIndex: 10 }}>
      <h3 style={{ margin: '0 0 8px' }}>MIDI Log</h3>
      <div style={{ fontSize: 11, fontFamily: 'monospace' }}>
        {entries.length === 0 && <div>No messages yet.</div>}
        {entries.map((e, i) => (
          <div key={i}>[{new Date(e.ts).toLocaleTimeString()}] {e.dir} | {e.desc} | {e.hex}</div>
        ))}
      </div>
    </div>
  );
}
