import { describe, it, expect } from 'vitest';
import { ALGO_LAYOUTS } from '../algoLayouts';

describe('algoLayouts', () => {
  it('has 1-8', () => {
    for (let i = 1; i <= 8; i++) expect(ALGO_LAYOUTS[i]).toBeTruthy();
  });
  it('nodes within viewBox', () => {
    for (let i = 1; i <= 8; i++) {
      for (const n of ALGO_LAYOUTS[i].nodes) {
        expect(n.x + n.w).toBeLessThanOrEqual(380);
        expect(n.y + n.h).toBeLessThanOrEqual(185);
      }
    }
  });
});
