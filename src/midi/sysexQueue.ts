export interface QueuedMessage {
  dedupKey: string;
  bytes: Uint8Array;
  delayMs: number;
  enqueuedAt: number;
}

export class ThrottledSysExQueue {
  private queue: QueuedMessage[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSend = 0;
  private minDelay: number;
  private onSend: (msg: QueuedMessage) => void;

  constructor(onSend: (msg: QueuedMessage) => void, minDelay = 12) {
    this.onSend = onSend;
    this.minDelay = minDelay;
  }

  push(dedupKey: string, bytes: Uint8Array, delayMs?: number): void {
    const delay = delayMs ?? (bytes.length >= 100 ? 40 : 12);
    const existing = this.queue.find((m) => m.dedupKey === dedupKey);
    if (existing) {
      existing.bytes = bytes;
      existing.delayMs = delay;
      existing.enqueuedAt = Date.now();
    } else {
      this.queue.push({ dedupKey, bytes, delayMs: delay, enqueuedAt: Date.now() });
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) return;
    const now = Date.now();
    const wait = Math.max(0, this.lastSend + this.minDelay - now);
    this.timer = setTimeout(() => this.flush(), wait);
  }

  private flush(): void {
    this.timer = null;
    if (this.queue.length === 0) return;
    const msg = this.queue.shift()!;
    this.lastSend = Date.now();
    this.onSend(msg);
    if (this.queue.length > 0) this.schedule();
  }

  get pending(): number { return this.queue.length; }
  clear(): void { this.queue = []; if (this.timer) { clearTimeout(this.timer); this.timer = null; } }
}
