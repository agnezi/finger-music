import { describe, expect, test } from 'vitest';
import { crossing, distance, distanceToSegment, project } from '../src/instrument/geometry';

const string = { a: { x: 100, y: 200 }, b: { x: 500, y: 200 } };

describe('cruzamento dedo × corda', () => {
  test('detecta o dedo que pula a corda entre dois quadros', () => {
    const hit = crossing(project({ x: 300, y: 150 }, string), project({ x: 300, y: 250 }, string));
    expect(hit).toBeCloseTo(0.5);
  });

  test('interpola o ponto do cruzamento em um movimento diagonal', () => {
    const hit = crossing(project({ x: 150, y: 190 }, string), project({ x: 350, y: 220 }, string));
    expect(hit).toBeCloseTo((150 + 200 / 3 - 100) / 400);
  });

  test('ficar do mesmo lado não é cruzamento', () => {
    expect(crossing(project({ x: 300, y: 150 }, string), project({ x: 300, y: 199 }, string))).toBeNull();
  });

  test('passar além da ponta não é cruzamento', () => {
    expect(crossing(project({ x: 550, y: 150 }, string), project({ x: 550, y: 250 }, string))).toBeNull();
  });

  test('parar exatamente em cima da corda conta uma vez só', () => {
    const above = project({ x: 300, y: 150 }, string);
    const on = project({ x: 300, y: 200 }, string);
    const below = project({ x: 300, y: 250 }, string);
    const hits = [crossing(above, on), crossing(on, below)].filter((h) => h !== null);
    expect(hits).toHaveLength(1);
  });

  test('a corda passar pelo dedo parado também conta', () => {
    const finger = { x: 300, y: 200 };
    const before = { a: { x: 100, y: 250 }, b: { x: 500, y: 250 } };
    const after = { a: { x: 100, y: 150 }, b: { x: 500, y: 150 } };
    expect(crossing(project(finger, before), project(finger, after))).toBeCloseTo(0.5);
  });

  test('corda sem comprimento não quebra a conta', () => {
    const p = { x: 10, y: 10 };
    const projection = project({ x: 20, y: 10 }, { a: p, b: p });
    expect(Number.isFinite(projection.along)).toBe(true);
    expect(Number.isFinite(projection.offset)).toBe(true);
  });
});

describe('distâncias', () => {
  test('entre pontos', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  test('até o segmento, inclusive além das pontas', () => {
    expect(distanceToSegment({ x: 300, y: 170 }, string)).toBeCloseTo(30);
    expect(distanceToSegment({ x: 530, y: 240 }, string)).toBeCloseTo(50);
  });
});
