export interface FB01Operator {
  tl: number;            // 0-127, 0=max (inverted)
  klsType: number;       // 0-3
  velSensTl: number;     // 0-7
  klsDepth: number;      // 0-15
  adjust: number;        // 0-15
  fine: number;          // 0-7
  mul: number;           // 0-15
  krsDepth: number;      // 0-3
  ar: number;            // 0-31
  am: boolean;           // true=carrier/on
  velSensAr: number;     // 0-3
  d1r: number;           // 0-31
  dt2: number;           // 0-3
  d2r: number;           // 0-31
  sl: number;            // 0-15 (inverted)
  rr: number;            // 0-15
}

export interface FB01Voice {
  name: string;
  userCode: number;
  lfoSpeed: number;
  lfoLoad: boolean;
  lfoAmd: number;
  lfoSync: boolean;
  lfoPmd: number;
  opEnable: boolean[];   // length 4, OP1..OP4
  algorithm: number;     // 0-7
  feedback: number;      // 0-7
  ams: number;           // 0-3
  pms: number;           // 0-7
  lfoWave: number;       // 0-3
  transpose: number;     // signed
  poly: boolean;
  portamento: number;    // 0-127
  pitchbendRange: number;// 0-12
  controller: number;    // 0-4
  operators: FB01Operator[]; // length 4, OP1..OP4
  rawParams: Uint8Array; // 64 unpacked params
}

export interface FB01Instrument {
  numNotes: number;
  midiChannel: number;
  upper: number;
  lower: number;
  bank: number;
  voice: number;
  detune: number;
  transpose: number;
  volume: number;
  pan: number;
  lfo: boolean;
  portamento: number;
  pitchbend: number;
  poly: boolean;
  controller: number;
  raw: Uint8Array; // 16 bytes
}

export interface FB01Config {
  sysChannel: number;
  memoryProtect: boolean;
  configNumber: number;
  masterDetune: number;
  masterVolume: number;
}

export interface AlgorithmTopology {
  carriers: number[]; // operator indices 0..3 (OP1..OP4)
  feedbackOp: number; // operator index with feedback (always OP4=3)
  connections: { mod: number; car: number }[];
}

export interface AlgorithmConnection { mod: number; car: number; }
export interface AlgorithmTopology {
  carriers: number[];
  feedbackOp: number;
  connections: AlgorithmConnection[];
}
export const ALGORITHM_TOPOLOGIES: Record<number, AlgorithmTopology> = {
  1: { carriers: [0], feedbackOp: 3, connections: [{mod:3,car:2},{mod:2,car:1},{mod:1,car:0}] },
  2: { carriers: [0], feedbackOp: 3, connections: [{mod:3,car:1},{mod:2,car:1},{mod:1,car:0}] },
  3: { carriers: [0], feedbackOp: 3, connections: [{mod:3,car:2},{mod:2,car:0},{mod:1,car:0}] },
  4: { carriers: [0], feedbackOp: 3, connections: [{mod:3,car:0},{mod:2,car:0},{mod:1,car:0}] },
  5: { carriers: [0,2], feedbackOp: 3, connections: [{mod:1,car:0},{mod:3,car:2}] },
  6: { carriers: [0,1,2], feedbackOp: 3, connections: [{mod:3,car:0},{mod:3,car:1},{mod:3,car:2}] },
  7: { carriers: [0, 1, 2], feedbackOp: 3, connections: [{mod:3,car:2}] },
  8: { carriers: [0,1,2,3], feedbackOp: 3, connections: [] },
};

export const FB01_LFO_WAVES = ['Sawtooth', 'Square', 'Triangle', 'Sample and Hold'];
export const FB01_KLS_TYPES = ['-Linear', '+Linear', '-Exponential', '+Exponential'];
