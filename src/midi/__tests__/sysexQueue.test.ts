import { describe, it, expect } from 'vitest';
import { ThrottledSysExQueue } from '../sysexQueue';

describe('ThrottledSysExQueue', () => {
  it('coalesces rapid updates on same key', async () => {
    const sent: any[] = [];
    const q = new ThrottledSysExQueue((m) => sent.push(m), 5);
    for (let i = 0; i < 100; i++) {
      q.push('k', new Uint8Array([i]), 12);
    }
    // wait for flush
    await new Promise((r) => setTimeout(r, 200));
    // only last value should be sent (coalesced) but timing: first flush sends one, rest collapse
    const vals = sent.map((m) => m.bytes[0]);
    expect(vals[vals.length - 1]).toBe(99);
    expect(sent.length).toBeLessThan(100);
  });

  it('different keys stay ordered', async () => {
    const sent: any[] = [];
    const q = new ThrottledSysExQueue((m) => sent.push(m), 1);
    q.push('a', new Uint8Array([1]));
    q.push('b', new Uint8Array([2]));
    await new Promise((r) => setTimeout(r, 100));
    expect(sent.map((m) => m.dedupKey)).toEqual(['a', 'b']);
  });
});
