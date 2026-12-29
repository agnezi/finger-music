import { config } from '../config';
import { midiToFrequency } from '../music/notes';
import { renderPluck } from './karplus';

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const DAMP_SECONDS = 0.015;
/** Sem saída de áudio o navegador nunca responde; depois disto o app segue mesmo mudo. */
const START_TIMEOUT_MS = 3000;

export class Player {
  private readonly context = new AudioContext({ latencyHint: 'interactive' });
  private readonly output: AudioNode;
  private readonly notes = new Map<number, AudioBuffer>();
  private readonly voices = new Map<number, Voice>();

  /** Precisa ser criado dentro de um clique: o navegador só libera som depois de uma ação da pessoa. */
  constructor() {
    void this.context.resume();
    const volume = new GainNode(this.context, { gain: config.audio.volume });
    const limiter = new DynamicsCompressorNode(this.context, {
      threshold: -10, knee: 6, ratio: 12, attack: 0.002, release: 0.15,
    });
    volume.connect(limiter).connect(this.context.destination);
    this.output = volume;
  }

  /** Espera a saída de áudio ligar e gera todas as notas, para o toque só precisar dar play. */
  async prepare(): Promise<void> {
    await Promise.race([
      this.context.resume(),
      new Promise((resolve) => setTimeout(resolve, START_TIMEOUT_MS)),
    ]);
    if (this.notes.size > 0) return;
    const { sampleRate } = this.context;
    const { decaySeconds, noteSeconds } = config.audio;
    for (let midi = config.notes.lowestMidi; midi <= config.notes.highestMidi; midi++) {
      const samples = renderPluck(midiToFrequency(midi), sampleRate, { seconds: noteSeconds, decaySeconds });
      const buffer = new AudioBuffer({ length: samples.length, sampleRate, numberOfChannels: 1 });
      buffer.getChannelData(0).set(samples);
      this.notes.set(midi, buffer);
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  pluck(stringId: number, midi: number, velocity: number): void {
    const buffer = this.notes.get(midi);
    if (!buffer) return;
    if (this.context.state !== 'running') void this.context.resume();
    this.damp(stringId);

    const source = new AudioBufferSourceNode(this.context, { buffer });
    const tone = new BiquadFilterNode(this.context, { type: 'lowpass', frequency: 1200 + 9000 * velocity ** 2, Q: 0.3 });
    const gain = new GainNode(this.context, { gain: velocity });
    source.connect(tone).connect(gain).connect(this.output);
    source.start();

    const voice = { source, gain };
    this.voices.set(stringId, voice);
    source.onended = () => {
      gain.disconnect();
      if (this.voices.get(stringId) === voice) this.voices.delete(stringId);
    };
  }

  /** Cala a corda, como a mão sobre ela. */
  damp(stringId: number): void {
    const voice = this.voices.get(stringId);
    if (!voice) return;
    const now = this.context.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, DAMP_SECONDS / 3);
    voice.source.stop(now + DAMP_SECONDS * 2);
    this.voices.delete(stringId);
  }

  dampAll(): void {
    for (const id of [...this.voices.keys()]) this.damp(id);
  }

  /** Atraso entre mandar tocar e o som sair, em ms. */
  get latencyMs(): number {
    return (this.context.baseLatency + (this.context.outputLatency || 0)) * 1000;
  }
}
