import { expect, test } from 'vitest';
import { syntheticHand } from '../src/debug/syntheticHand';
import { HandTracker } from '../src/vision/handTracker';

const frame = { width: 1280, height: 720 };
const left = (dx = 0) => syntheticHand({ tip: { x: 300 + dx, y: 300 }, gap: 0.9 });
const right = (dx = 0) => syntheticHand({ tip: { x: 900 + dx, y: 300 }, gap: 0.9, mirrored: true });

test('mantém a identidade quando a ordem da lista troca', () => {
  const tracker = new HandTracker(frame);
  const [l, r] = tracker.update([left(), right()], 0);
  const next = tracker.update([right(10), left(10)], 33);
  expect(next.find((h) => h.id === l!.id)!.points).toEqual(left(10));
  expect(next.find((h) => h.id === r!.id)!.points).toEqual(right(10));
});

test('uma perda de 100 ms mantém a mão, marcada como não visível', () => {
  const tracker = new HandTracker(frame);
  const id = tracker.update([left()], 0)[0]!.id;
  expect(tracker.update([], 33)).toMatchObject([{ id, visible: false }]);
  expect(tracker.update([left(20)], 100)).toMatchObject([{ id, visible: true }]);
});

test('depois de 150 ms a mão é esquecida e volta com outra identidade', () => {
  const tracker = new HandTracker(frame);
  const id = tracker.update([left()], 0)[0]!.id;
  expect(tracker.update([], 200)).toEqual([]);
  expect(tracker.update([left()], 233)[0]!.id).not.toBe(id);
});

test('uma pausa longa sem quadros também esquece a mão', () => {
  const tracker = new HandTracker(frame);
  const id = tracker.update([left()], 0)[0]!.id;
  expect(tracker.update([left()], 5000)[0]!.id).not.toBe(id);
});

test('com uma mão sumida, a outra não herda a identidade dela', () => {
  const tracker = new HandTracker(frame);
  const [, r] = tracker.update([left(), right()], 0);
  const next = tracker.update([right(5)], 33);
  expect(next.find((h) => h.visible)!.id).toBe(r!.id);
});

test('a mesma mão detectada duas vezes conta como uma', () => {
  const tracker = new HandTracker(frame);
  expect(tracker.update([left(), left(6)], 0)).toHaveLength(1);
});

test('duas mãos juntas em pinça continuam sendo duas', () => {
  const tracker = new HandTracker(frame);
  const tip = { x: 600, y: 300 };
  const hands = [syntheticHand({ tip, gap: 0.05 }), syntheticHand({ tip, gap: 0.05, mirrored: true })];
  expect(tracker.update(hands, 0)).toHaveLength(2);
});
