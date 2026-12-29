import { config } from '../config';

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

/**
 * Converte o comprimento da corda (fração da largura do quadro) em nota MIDI.
 * Cada semitom ocupa a mesma distância. Informe a nota atual para que um tremor
 * na fronteira entre duas notas não fique alternando entre elas.
 */
export function lengthToMidi(length: number, current?: number): number {
  const { lowestMidi, highestMidi, longest, shortest, hysteresis } = config.notes;
  const position = ((longest - length) / (longest - shortest)) * (highestMidi - lowestMidi);
  const exact = lowestMidi + Math.min(Math.max(position, 0), highestMidi - lowestMidi);
  if (current !== undefined && Math.abs(exact - current) < 0.5 + hysteresis) return current;
  return Math.round(exact);
}

export function noteName(midi: number): string {
  return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}
