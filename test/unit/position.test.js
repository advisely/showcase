import { describe, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { calculatePositionsForMultipleCards, rectanglesOverlap } from '../../src/utils/position';

const rect = fc.record({
  x: fc.integer({ min: -400, max: 400 }),
  y: fc.integer({ min: -400, max: 400 }),
  width: fc.integer({ min: 1, max: 600 }),
  height: fc.integer({ min: 1, max: 600 }),
});

describe('card placement', () => {
  test('overlap does not depend on which card is asked first', () => {
    fc.assert(fc.property(rect, rect, (a, b) => rectanglesOverlap(a, b) === rectanglesOverlap(b, a)));
  });

  test('cards closer than the buffer count as overlapping, on every side', () => {
    const a = { x: 0, y: 0, width: 100, height: 100 };
    for (const [x, y] of [[120, 0], [-120, 0], [0, 120], [0, -120]]) expect(rectanglesOverlap(a, { ...a, x, y })).toBe(true);
    for (const [x, y] of [[131, 0], [-131, 0], [0, 131], [0, -131]]) expect(rectanglesOverlap(a, { ...a, x, y })).toBe(false);
  });

  test('the first card lands where it was asked to on an empty board', () => {
    expect(calculatePositionsForMultipleCards(1, { x: 40, y: 60 }, { width: 300, height: 200 }, [])).toEqual([{ x: 40, y: 60 }]);
  });

  test('a small batch never overlaps', () => {
    const size = { width: 300, height: 200 };
    const placed = calculatePositionsForMultipleCards(6, { x: 0, y: 0 }, size, []);
    for (const [i, a] of placed.entries()) {
      for (const b of placed.slice(i + 1)) expect(rectanglesOverlap({ ...a, ...size }, { ...b, ...size }, 0)).toBe(false);
    }
  });

  test('no files means no positions', () => {
    expect(calculatePositionsForMultipleCards(0, { x: 0, y: 0 }, { width: 300, height: 200 }, [])).toEqual([]);
  });
});
