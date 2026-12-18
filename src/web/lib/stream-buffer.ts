/**
 * Sammelt Text-Stücke und gibt sie höchstens einmal pro Bildschirm-Frame weiter.
 * So bleibt die Oberfläche auch bei sehr schnellen Modellen flüssig (60/120 fps).
 */
export class FrameBuffer {
  private pending = '';
  private frame: number | null = null;

  constructor(private readonly flush: (text: string) => void) {}

  push(text: string): void {
    this.pending += text;
    if (this.frame === null) this.frame = requestAnimationFrame(() => this.drain());
  }

  drain(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    if (!this.pending) return;
    const text = this.pending;
    this.pending = '';
    this.flush(text);
  }
}

/** Anzahl laufender Streams – Updates der App werden erst danach angewendet. */
let active = 0;
const idleListeners = new Set<() => void>();

export function streamStarted(): void {
  active++;
}

export function streamEnded(): void {
  active = Math.max(0, active - 1);
  if (active === 0) for (const listener of idleListeners) listener();
}

export function streamsIdle(): boolean {
  return active === 0;
}

export function onStreamsIdle(listener: () => void): () => void {
  idleListeners.add(listener);
  return () => idleListeners.delete(listener);
}
