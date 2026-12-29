import { describe, expect, test } from 'vitest';
import { config } from '../src/config';
import { lengthToMidi, midiToFrequency, noteName } from '../src/music/notes';

const { longest, shortest } = config.notes;
const step = (longest - shortest) / 36;

describe('comprimento → nota', () => {
  test('a corda mais longa é C3 e a mais curta é C6', () => {
    expect(noteName(lengthToMidi(longest))).toBe('C3');
    expect(noteName(lengthToMidi(shortest))).toBe('C6');
  });

  test('fora dos limites fica na nota extrema', () => {
    expect(lengthToMidi(1.1)).toBe(48);
    expect(lengthToMidi(0.01)).toBe(84);
  });

  test('passa por todos os semitons, sem pular nenhum', () => {
    const seen = new Set<number>();
    for (let l = longest; l >= shortest - 1e-9; l -= step / 10) seen.add(lengthToMidi(l));
    expect([...seen]).toEqual(Array.from({ length: 37 }, (_, i) => 48 + i));
  });

  test('tremer na fronteira não troca a nota', () => {
    const boundary = longest - 10.5 * step;
    expect(lengthToMidi(boundary - step * 0.1, 58)).toBe(58);
    expect(lengthToMidi(boundary + step * 0.1, 59)).toBe(59);
  });

  test('passar com folga da fronteira troca a nota', () => {
    const boundary = longest - 10.5 * step;
    expect(lengthToMidi(boundary - step * 0.3, 58)).toBe(59);
    expect(lengthToMidi(boundary + step * 0.3, 59)).toBe(58);
  });
});

describe('nomes e frequências', () => {
  test('usa bemóis, como na foto', () => {
    expect([68, 75, 70, 61, 66].map(noteName)).toEqual(['A♭4', 'E♭5', 'B♭4', 'D♭4', 'G♭4']);
  });

  test('A4 é 440 Hz e cada oitava dobra', () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(81)).toBeCloseTo(880, 9);
    expect(midiToFrequency(60)).toBeCloseTo(261.626, 3);
  });
});
