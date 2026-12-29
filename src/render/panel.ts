import type { InstrumentEvent } from '../instrument/instrument';
import { noteName } from '../music/notes';

const LINES = 10;

export interface PanelStats {
  fps: number;
  hands: number;
  points: number;
  strings: number;
  /** Do instante em que a câmera capturou a imagem até o app reagir; null quando não há câmera. */
  imageMs: number | null;
  detectionMs: number | null;
  audioMs: number;
}

/** O quadro "live tracking" no canto da tela. */
export class Panel {
  private readonly log: HTMLElement;

  constructor(private readonly root: HTMLElement) {
    this.log = root.querySelector('[data-log]')!;
  }

  show(): void {
    this.root.hidden = false;
  }

  setStats(stats: PanelStats): void {
    this.set('fps', `${Math.round(stats.fps)} fps`);
    this.set('hands', String(stats.hands));
    this.set('points', String(stats.points));
    this.set('strings', String(stats.strings));
    this.set('image', milliseconds(stats.imageMs));
    this.set('detection', milliseconds(stats.detectionMs));
    this.set('audio', milliseconds(stats.audioMs));
  }

  add(event: InstrumentEvent): void {
    const [cause, effect, color] = describe(event);
    const line = document.createElement('li');
    const left = document.createElement('span');
    left.textContent = `> ${cause}`;
    left.style.color = color;
    const right = document.createElement('span');
    right.textContent = `→ ${effect}`;
    line.append(left, right);
    this.log.append(line);
    while (this.log.children.length > LINES) this.log.firstElementChild!.remove();
  }

  private set(name: string, value: string): void {
    const element = this.root.querySelector(`[data-stat="${name}"]`)!;
    if (element.textContent !== value) element.textContent = value;
  }
}

function describe(event: InstrumentEvent): [cause: string, effect: string, color: string] {
  switch (event.type) {
    case 'pinch':
      return [`dedos juntos, vão ${decimal(event.gap)}`, 'pinça', '#5fcbe6'];
    case 'release':
      return [`dedos abertos, vão ${decimal(event.gap)}`, 'solta', '#8f9aa3'];
    case 'create':
      return ['duas pinças se afastam', 'cria corda', '#ffd34d'];
    case 'grab':
      return ['pinça na ponta', 'agarra corda', '#5fcbe6'];
    case 'delete':
      return ['corda curta demais', 'apaga corda', '#ff6b6b'];
    case 'pluck':
      return [
        `toque ${Math.round(event.speed)} px/s`,
        `toca ${noteName(event.string.midi)}`,
        `hsl(${(event.string.midi % 12) * 30} 85% 72%)`,
      ];
  }
}

function milliseconds(value: number | null): string {
  return value === null ? '–' : `${Math.round(value)} ms`;
}

function decimal(value: number): string {
  return value.toFixed(2).replace('.', ',');
}
