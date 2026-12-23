export interface Node { id: number; x: number; y: number; w: number; h: number; }
export interface Conn { from: number; to: number; }
export interface AlgoLayout { nodes: Node[]; conns: Conn[]; carriers: number[]; feedback: number; }
const W = 68, H = 32;
function n(id: number, x: number, y: number): Node { return { id, x, y, w: W, h: H }; }
export const ALGO_LAYOUTS: Record<number, AlgoLayout> = {
  1: { carriers: [0], feedback: 3, nodes: [n(3,156,20), n(2,156,60), n(1,156,100), n(0,156,140)], conns: [{from:3,to:2},{from:2,to:1},{from:1,to:0}] },
  2: { carriers: [0], feedback: 3, nodes: [n(2,96,20), n(3,220,20), n(1,156,80), n(0,156,140)], conns: [{from:2,to:1},{from:3,to:1},{from:1,to:0}] },
  3: { carriers: [0], feedback: 3, nodes: [n(3,220,20), n(2,220,80), n(1,96,80), n(0,156,140)], conns: [{from:3,to:2},{from:2,to:0},{from:1,to:0}] },
  4: { carriers: [0], feedback: 3, nodes: [n(1,60,20), n(2,156,20), n(3,252,20), n(0,156,140)], conns: [{from:1,to:0},{from:2,to:0},{from:3,to:0}] },
  5: { carriers: [0,2], feedback: 3, nodes: [n(1,96,20), n(0,96,80), n(3,252,20), n(2,252,80)], conns: [{from:1,to:0},{from:3,to:2}] },
  6: { carriers: [0,1,2], feedback: 3, nodes: [n(3,156,20), n(0,60,100), n(1,156,100), n(2,252,100)], conns: [{from:3,to:0},{from:3,to:1},{from:3,to:2}] },
  7: { carriers: [0,1,2], feedback: 3, nodes: [n(3,252,20), n(2,252,80), n(0,60,140), n(1,156,140)], conns: [{from:3,to:2}] },
  8: { carriers: [0,1,2,3], feedback: 3, nodes: [n(0,24,140), n(1,102,140), n(2,180,140), n(3,258,140)], conns: [] },
};
