import { describe, expect, test } from 'vitest';
import { renderPluck } from '../src/audio/karplus';
import { midiToFrequency, noteName } from '../src/music/notes';

const SAMPLE_RATE = 48000;

/** Mede a frequência pela autocorrelação vários períodos à frente, onde o erro fica diluído. */
function measureFrequency(samples: Float32Array, expected: number): number {
  const periods = 10;
  const start = 4800;
  const size = 6000;
  const center = (periods * SAMPLE_RATE) / expected;
  const reach = (0.4 * SAMPLE_RATE) / expected;
  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += samples[i]! * samples[i + lag]!;
    return sum;
  };
  let best = 0;
  let bestValue = -Infinity;
  for (let lag = Math.floor(center - reach); lag <= center + reach; lag++) {
    const value = correlation(lag);
    if (value > bestValue) [best, bestValue] = [lag, value];
  }
  const before = correlation(best - 1);
  const after = correlation(best + 1);
  const peak = best + (before - after) / (2 * (before - 2 * bestValue + after));
  return (periods * SAMPLE_RATE) / peak;
}

const rms = (samples: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i]! ** 2;
  return Math.sqrt(sum / (to - from));
};

describe('corda dedilhada', () => {
  test.each(Array.from({ length: 37 }, (_, i) => 48 + i))('nota midi %i fica a até 5 cents', (midi) => {
    const expected = midiToFrequency(midi);
    const samples = renderPluck(expected, SAMPLE_RATE, { seconds: 0.6, decaySeconds: 3.5 });
    const cents = 1200 * Math.log2(measureFrequency(samples, expected) / expected);
    expect(Math.abs(cents), `${noteName(midi)}: ${cents.toFixed(2)} cents`).toBeLessThan(5);
  });

  test('o som decai e termina em silêncio, sem estalo', () => {
    const samples = renderPluck(261.6, SAMPLE_RATE, { seconds: 2, decaySeconds: 1.5 });
    expect(rms(samples, 72000, 77000)).toBeLessThan(rms(samples, 2000, 7000) * 0.2);
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
  });

  test('todas as notas têm o mesmo pico e nenhuma estoura', () => {
    for (const midi of [48, 60, 72, 84]) {
      const samples = renderPluck(midiToFrequency(midi), SAMPLE_RATE, { seconds: 1, decaySeconds: 3.5 });
      expect(samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)).toBeCloseTo(0.9, 2);
    }
  });
});
