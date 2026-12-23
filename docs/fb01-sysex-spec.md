# FB-01 SysEx Specification (Verified)

## Voice Dump (139 bytes)
Header: `F0 43 75 SS 08 00 00 01 00` (SS = system channel)
Then 128 nibble bytes (64 params × 2, low nibble first), then checksum `(-sum)&0x7F`, then `F7`.

Wire offset = 0x09 + 2*rawIndex. Raw params 0x00-0x3F.

### Voice params (raw index)
- 0x00-0x06: name (7 ASCII, nibble-paired)
- 0x07: user code
- 0x08: LFO speed
- 0x09: LFO load (bit7) / AMD (bits0-6)
- 0x0A: LFO sync (bit7) / PMD (bits0-6)
- 0x0B: OP1..OP4 enable (bits6,5,4,3)
- 0x0C: algorithm (bits0-2) / feedback (bits3-5)
- 0x0D: AMS (bits0-1) / PMS (bits4-6)
- 0x0E: LFO wave (bits5-6): 0=saw,1=square,2=triangle,3=S&H
- 0x0F: transpose (2's complement)
- 0x10-0x2F: operators (4 blocks × 8 params), dump order OP4,OP3,OP2,OP1
- 0x30-0x39: reserved (manual claims 0x34 = poly/portamento; real data uses 0x3A)
- 0x3A: poly (bit7) / portamento (bits0-6) [effective]
- 0x3B: pitchbend range (bits0-3) / controller (bits4-6)

### Operator block (8 params, 16 bytes)
- 0x00: TL (0=max, inverted)
- 0x01: KLS type bit0 (bit7) / vel sens TL (bits4-6)
- 0x02: KLS depth (high nibble) / adjust (low nibble)
- 0x03: KLS type bit1 (bit6) / FINE (bits4-6) / MUL (bits0-3)
- 0x04: KRS depth (bits6-7) / AR (bits0-4)
- 0x05: AM (bit7: 0=modulator,1=carrier) / vel sens AR (bits5-6) / D1R (bits0-4)
- 0x06: DT2 (bits6-7) / D2R (bits0-4)
- 0x07: SL (high nibble, inverted) / RR (low nibble)

KLS types: 0=-Linear,1=+Linear,2=-Exponential,3=+Exponential.

## Real-Time SysEx
- Voice param: `F0 43 75 SS II (rawIdx+0x40) ll hh F7` (II=0x18+inst)
- Operator param: `F0 43 75 SS II (rawIdx + (3-opIndex)*8 + 0x50) ll hh F7`
  (OP1 (opIndex0) TL -> 0x68; OP4 (opIndex3) TL -> 0x50)
- Instrument param: `F0 43 75 SS II pp vv F7` (pp 0x00-0x1F)
- Config param: `F0 43 75 SS 10 pp vv F7` (pp 0x20-0x24)

## Algorithms (carriers; feedback always OP4=index3)
1: carriers [OP1]; connections OP4->OP3->OP2->OP1
2: carriers [OP1]; connections OP4->OP2, OP3->OP2, OP2->OP1
3: carriers [OP1]; connections OP4->OP3->OP1, OP2->OP1
4: carriers [OP1]; connections OP4->OP1, OP3->OP1, OP2->OP1
5: carriers [OP1,OP3]; connections OP2->OP1, OP4->OP3
6: carriers [OP1,OP2,OP3]; connections OP4->OP1, OP4->OP2, OP4->OP3
7: carriers [OP1,OP2,OP3]; connections OP4->OP3->OP2->OP1 (3 carriers)
8: carriers [OP1,OP2,OP3,OP4]; no modulation

OP Enable bit mapping (raw 0x0B): bit6=OP1, bit5=OP2, bit4=OP3, bit3=OP4.
FINE (raw 0x03 bits4-6) is unsigned 0-7 (subtle pitch offset); ADJ (raw 0x02 low nibble) 0-15 adjusts TL level.
