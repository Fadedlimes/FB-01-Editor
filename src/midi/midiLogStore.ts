export interface LogEntry { ts: number; dir: 'TX' | 'RX' | 'SYS' | 'ERR' | 'THRU'; desc: string; hex: string; }
const MAX = 500;
let entries: LogEntry[] = [];
const subs = new Set<(e: LogEntry[]) => void>();
export function pushLog(e: LogEntry) {
  entries = [...entries, e].slice(-MAX);
  subs.forEach((cb) => cb(entries));
}
export function getLog() { return entries; }
export function subscribe(cb: (e: LogEntry[]) => void) { subs.add(cb); cb(entries); return () => { subs.delete(cb); }; }
export function clearLog() { entries = []; subs.forEach((cb) => cb(entries)); }
