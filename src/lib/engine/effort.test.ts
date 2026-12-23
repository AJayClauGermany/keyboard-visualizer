import { describe, expect, it } from 'vitest';
import { decodeWeights, DEFAULT_WEIGHTS, encodeWeights, grade, MAX_WEIGHT } from './effort';

describe('weights in links', () => {
  it('round-trips only what differs from the defaults', () => {
    expect(encodeWeights(DEFAULT_WEIGHTS)).toBe('');
    const w = { ...DEFAULT_WEIGHTS, number: 3, shift: 0 };
    expect(encodeWeights(w)).toBe('number:3,shift:0');
    expect(decodeWeights(encodeWeights(w))).toEqual(w);
  });
  it('ignores junk and clamps values', () => {
    expect(decodeWeights(null)).toEqual(DEFAULT_WEIGHTS);
    expect(decodeWeights('nope:3,top:abc,bottom:,shift')).toEqual(DEFAULT_WEIGHTS);
    expect(decodeWeights('number:-2,top:999')).toMatchObject({ number: 0, top: MAX_WEIGHT });
  });
});

describe('grade', () => {
  it('uses exclusive upper bounds', () => {
    expect([1.9, 2, 3.2, 4.6, Infinity].map(grade)).toEqual(['easy', 'moderate', 'hard', 'very-hard', 'impossible']);
  });
});
