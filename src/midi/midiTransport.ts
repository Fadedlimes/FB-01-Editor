import { pushLog } from './midiLogStore';

export interface MidiPortInfo { id: string; name: string; }

export interface TxLogEntry { ts: number; dir: 'TX' | 'RX' | 'SYS' | 'ERR' | 'THRU'; desc: string; hex: string; }

export interface MidiTransport {
  listPorts(): Promise<{ inputs: MidiPortInfo[]; outputs: MidiPortInfo[] }>;
  selectOutput(id: string | null): void;
  selectInput(id: string | null): void;
  selectThruInput(id: string | null): void;
  getSelectedOutputId(): string | null;
  getSelectedInputId(): string | null;
  getSelectedThruInputId(): string | null;
  sendSysEx(bytes: Uint8Array, desc?: string): void;
  sendNoteOn(note: number, velocity?: number, channel?: number): void;
  sendNoteOff(note: number, channel?: number): void;
  panic(): void;
  onMidiMessage(cb: (bytes: Uint8Array) => void): void;
  onTxLog(cb: (entry: TxLogEntry) => void): void;
}

export class MockMidiTransport implements MidiTransport {
  private output: any = null;
  private input: any = null;
  private outputId: string | null = null;
  private inputId: string | null = null;
  private thruInputId: string | null = null;
  private msgCb: ((b: Uint8Array) => void) | null = null;
  private logCb: ((e: TxLogEntry) => void) | null = null;
  private log: TxLogEntry[] = [];

  async listPorts() {
    this.selectOutput('mock-out');
    this.selectInput('mock-in');
    const ports = { inputs: [{ id: 'mock-in', name: 'Mock Input' }], outputs: [{ id: 'mock-out', name: 'Mock Output' }] };
    const entry: TxLogEntry = { ts: Date.now(), dir: 'SYS', desc: `Web MIDI ready (sysex=true) Out=Mock Output In=Mock Input`, hex: '' };
    this.log.push(entry); pushLog(entry); this.logCb?.(entry);
    return ports;
  }
  selectOutput(id: string | null) { this.output = id ? { id, name: id } : null; this.outputId = id; }
  selectInput(id: string | null) {
    this.inputId = id;
    if (this.input) this.input.onmidimessage = null;
    this.input = id ? { id, name: id, onmidimessage: null } : null;
    if (this.input) this.input.onmidimessage = (e: any) => {
      const bytes = new Uint8Array(e.data);
      this.msgCb?.(bytes);
      const entry: TxLogEntry = { ts: Date.now(), dir: 'RX', desc: 'MIDI', hex: Array.from(bytes).map((b: number) => b.toString(16).padStart(2, '0')).join(' ') };
      this.log.push(entry); if (this.log.length > 256) this.log.shift();
      pushLog(entry); this.logCb?.(entry);
    };
  }
  selectThruInput(id: string | null) { this.thruInputId = id; }
  getSelectedOutputId(): string | null { return this.outputId; }
  getSelectedOutputName(): string | null { return this.output?.name ?? null; }
  getSelectedInputId(): string | null { return this.inputId; }
  getSelectedThruInputId(): string | null { return this.thruInputId; }
  sendSysEx(bytes: Uint8Array, desc?: string): void {
    const label = desc || 'SysEx';
    if (!this.output) {
      const entry: TxLogEntry = { ts: Date.now(), dir: 'ERR', desc: `TX (NO PORT) ${label}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
      this.log.push(entry); pushLog(entry); this.logCb?.(entry);
      return;
    }
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: label, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  sendNoteOn(note: number, velocity = 100, channel = 0): void {
    const name = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][note % 12] + (Math.floor(note / 12) - 1);
    const bytes = new Uint8Array([0x90 | (channel & 0x0F), note & 0x7F, velocity & 0x7F]);
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: `Note On ${name} (${note}) vel=${velocity}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  sendNoteOff(note: number, channel = 0): void {
    const bytes = new Uint8Array([0x80 | (channel & 0x0F), note & 0x7F, 0]);
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: `Note Off ${note}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  panic(): void {
    const bytes = new Uint8Array([0xB0, 123, 0]);
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: 'Panic (All Notes Off, CC123)', hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  getLog(): TxLogEntry[] { return [...this.log]; }
  onMidiMessage(cb: (bytes: Uint8Array) => void): void { this.msgCb = cb; }
  onTxLog(cb: (entry: TxLogEntry) => void): void { this.logCb = cb; }
}

export class WebMidiTransport implements MidiTransport {
  private access: any = null;
  private output: any = null;
  private input: any = null;
  private thruInput: any = null;
  private thruInputId: string | null = null;
  private outputId: string | null = null;
  private inputId: string | null = null;
  private msgCb: ((b: Uint8Array) => void) | null = null;
  private logCb: ((e: TxLogEntry) => void) | null = null;
  private log: TxLogEntry[] = [];

  async listPorts() {
    if (!this.access) this.access = await (navigator as any).requestMIDIAccess({ sysex: true });
    const inputs: MidiPortInfo[] = []; const outputs: MidiPortInfo[] = [];
    this.access.inputs.forEach((p: any) => inputs.push({ id: p.id, name: p.name }));
    this.access.outputs.forEach((p: any) => outputs.push({ id: p.id, name: p.name }));
    const prefOut = outputs.find((p) => !/through|microsoft gs wavetable|iac driver/i.test(p.name)) ?? outputs[0];
    const prefIn = inputs.find((p) => !/through|microsoft gs wavetable|iac driver/i.test(p.name)) ?? inputs[0];
    if (!this.output && prefOut) this.selectOutput(prefOut.id);
    if (!this.input && prefIn) this.selectInput(prefIn.id);
    this.access.onstatechange = () => { this.listPorts(); };
    const entry: TxLogEntry = { ts: Date.now(), dir: 'SYS', desc: `Web MIDI ready (sysex=${!!this.access.sysexEnabled}) Out=${this.output?.name ?? 'none'} In=${this.input?.name ?? 'none'}`, hex: '' };
    this.log.push(entry); pushLog(entry); this.logCb?.(entry);
    return { inputs, outputs };
  }
  selectOutput(id: string | null) {
    if (!this.access || !id) { this.output = null; this.outputId = null; return; }
    this.output = this.access.outputs.get(id);
    this.outputId = id;
    if (this.output) this.output.name = this.output.name || id;
  }
  selectInput(id: string | null) {
    if (this.input) this.input.onmidimessage = null;
    if (!this.access || !id) { this.input = null; this.inputId = null; return; }
    this.input = this.access.inputs.get(id);
    this.inputId = id;
    if (this.input) {
      this.input.onmidimessage = (e: any) => {
        const bytes = new Uint8Array(e.data);
        // Skip MIDI Real-Time clock (0xF8) and active sensing (0xFE) spam.
        if (bytes.length && (bytes[0] === 0xF8 || bytes[0] === 0xFE)) return;
        this.msgCb?.(bytes);
        const entry: TxLogEntry = { ts: Date.now(), dir: 'RX', desc: 'MIDI', hex: Array.from(bytes).map((b: number) => b.toString(16).padStart(2, '0')).join(' ') };
        this.log.push(entry); if (this.log.length > 256) this.log.shift();
        pushLog(entry); this.logCb?.(entry);
      };
    }
  }
  selectThruInput(id: string | null) {
    if (this.thruInput) this.thruInput.onmidimessage = null;
    if (!this.access || !id) { this.thruInput = null; this.thruInputId = null; return; }
    this.thruInput = this.access.inputs.get(id);
    this.thruInputId = id;
    if (this.thruInput) {
      this.thruInput.onmidimessage = (e: any) => {
        const bytes = new Uint8Array(e.data);
        if (bytes.length && (bytes[0] === 0xF8 || bytes[0] === 0xFE)) return;
        // Pause THRU during an active bank upload.
        if ((window as any)?.__fb01UploadingBank) return;
        if (bytes.length && bytes[0] >= 0x80 && bytes[0] <= 0xEF) {
          try { this.output?.send(bytes); } catch (err) { /* */ }
          const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: 'THRU ' + Array.from(bytes).map((b:number)=>b.toString(16).padStart(2,'0')).join(' '), hex: Array.from(bytes).map((b:number)=>b.toString(16).padStart(2,'0')).join(' ') };
          pushLog(entry); this.logCb?.(entry);
        }
      };
    }
  }
  getSelectedOutputId(): string | null { return this.outputId; }
  getSelectedOutputName(): string | null { return this.output?.name ?? null; }
  getSelectedInputId(): string | null { return this.inputId; }
  getSelectedThruInputId(): string | null { return this.thruInputId; }
  sendSysEx(bytes: Uint8Array, desc?: string): void {
    const label = desc || 'SysEx';
    if (!this.output) {
      const entry: TxLogEntry = { ts: Date.now(), dir: 'ERR', desc: `TX (NO PORT) ${label}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
      this.log.push(entry); pushLog(entry); this.logCb?.(entry);
      return;
    }
    try { this.output.send(bytes); }
    catch (e) {
      const entry: TxLogEntry = { ts: Date.now(), dir: 'ERR', desc: `TX ERR ${label}: ${String(e)}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
      this.log.push(entry); pushLog(entry); this.logCb?.(entry);
      return;
    }
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: label, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  sendNoteOn(note: number, velocity = 100, channel = 0): void {
    const name = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][note % 12] + (Math.floor(note / 12) - 1);
    const bytes = new Uint8Array([0x90 | (channel & 0x0F), note & 0x7F, velocity & 0x7F]);
    if (!this.output) {
      const entry: TxLogEntry = { ts: Date.now(), dir: 'ERR', desc: `TX (NO PORT) Note On ${name}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
      this.log.push(entry); pushLog(entry); this.logCb?.(entry);
      return;
    }
    try { this.output.send(bytes); } catch (e) { /* log */ }
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: `Note On ${name} (${note}) vel=${velocity}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  sendNoteOff(note: number, channel = 0): void {
    const bytes = new Uint8Array([0x80 | (channel & 0x0F), note & 0x7F, 0]);
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: `Note Off ${note}`, hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
    try { this.output?.send(bytes); } catch (e) { /* */ }
  }
  panic(): void {
    const bytes = new Uint8Array([0xB0, 123, 0]);
    try { this.output?.send(bytes); } catch (e) { /* */ }
    const entry: TxLogEntry = { ts: Date.now(), dir: 'TX', desc: 'Panic (All Notes Off, CC123)', hex: Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ') };
    this.log.push(entry); if (this.log.length > 256) this.log.shift();
    pushLog(entry); this.logCb?.(entry);
  }
  onMidiMessage(cb: (bytes: Uint8Array) => void): void { this.msgCb = cb; }
  onTxLog(cb: (entry: TxLogEntry) => void): void { this.logCb = cb; }
}
