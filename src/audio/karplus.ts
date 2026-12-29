export interface PluckOptions {
  seconds: number;
  /** Tempo para o som cair 60 dB. */
  decaySeconds: number;
}

const PEAK = 0.9;
/** Onde a corda é beliscada, em fração do comprimento. Perto da ponta soa mais metálico. */
const PICK_POSITION = 0.2;

/**
 * Corda dedilhada por Karplus-Strong: um sopro de ruído circula em uma linha de atraso com o
 * tamanho de um período e perde agudos a cada volta. O período quase nunca é um número inteiro
 * de amostras; um filtro passa-tudo cobre a fração que falta, senão as notas agudas desafinam.
 */
export function renderPluck(frequency: number, sampleRate: number, options: PluckOptions): Float32Array {
  const omega = (2 * Math.PI * frequency) / sampleRate;
  const averagingDelay = 0.5;
  const remaining = sampleRate / frequency - averagingDelay;
  const delay = Math.floor(remaining - 0.3);
  const fraction = remaining - delay;
  const allpass = Math.sin(((1 - fraction) * omega) / 2) / Math.sin(((1 + fraction) * omega) / 2);

  const gainPerPeriod = 10 ** (-3 / (frequency * options.decaySeconds));
  const feedback = Math.min(gainPerPeriod / Math.cos(omega / 2), 0.99999);

  const out = new Float32Array(Math.round(options.seconds * sampleRate));
  out.set(excitation(delay).subarray(0, out.length));

  let previousIn = 0;
  let previousOut = 0;
  for (let n = delay; n < out.length; n++) {
    const averaged = 0.5 * (out[n - delay]! + (n > delay ? out[n - delay - 1]! : 0));
    const delayed = allpass * averaged + previousIn - allpass * previousOut;
    previousIn = averaged;
    previousOut = delayed;
    out[n] = out[n]! + feedback * delayed;
  }

  normalize(out);
  fadeOut(out, Math.round(out.length * 0.15));
  return out;
}

function excitation(length: number): Float32Array {
  const random = seededRandom(7);
  const noise = new Float32Array(length);
  let smooth = 0;
  for (let i = 0; i < length; i++) {
    smooth += 0.55 * (random() * 2 - 1 - smooth);
    noise[i] = smooth;
  }
  const pick = Math.max(1, Math.round(length * PICK_POSITION));
  const burst = noise.map((v, i) => v - noise[(i - pick + length) % length]!);
  const mean = burst.reduce((sum, v) => sum + v, 0) / length;
  return burst.map((v) => v - mean);
}

/** Ruído sempre igual, para cada nota soar igual a cada vez que o app abre. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function normalize(samples: Float32Array): void {
  const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  if (peak > 0) for (let i = 0; i < samples.length; i++) samples[i]! *= PEAK / peak;
}

function fadeOut(samples: Float32Array, length: number): void {
  const start = samples.length - length;
  for (let i = 0; i < length; i++) samples[start + i]! *= 1 - (i + 1) / length;
}
