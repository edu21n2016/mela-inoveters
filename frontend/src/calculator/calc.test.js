import { describe, it, expect } from 'vitest';
import { evaluate, format, press, initialState } from './calc.js';

const type = (keys) => [...keys].reduce(press, initialState);

describe('evaluate', () => {
  it('does × and ÷ before + and −', () => {
    expect(evaluate('2+3×4')).toBe(14);
    expect(evaluate('10−6÷2')).toBe(7);
  });
  it('handles negative numbers and percent', () => {
    expect(evaluate('−5+2')).toBe(-3);
    expect(evaluate('3×−2')).toBe(-6);
    expect(evaluate('50%')).toBe(0.5);
  });
  it('returns null for division by zero and bad input', () => {
    expect(evaluate('4÷0')).toBeNull();
    expect(evaluate('4+')).toBeNull();
    expect(evaluate('')).toBeNull();
  });
});

describe('format', () => {
  it('removes floating-point noise', () => {
    expect(format(0.1 + 0.2)).toBe('0.3');
  });
  it('shows Error for null', () => {
    expect(format(null)).toBe('Error');
  });
});

describe('press', () => {
  it('calculates a typed sum', () => {
    expect(type('12+30=').result).toBe('42');
  });
  it('replaces an operator pressed twice', () => {
    expect(type('8+×2').expr).toBe('8×2');
  });
  it('keeps one decimal point per number', () => {
    expect(type('1..5').expr).toBe('1.5');
    expect(type('.5').expr).toBe('0.5');
  });
  it('continues from the result after =', () => {
    expect(type('2+2=×3=').result).toBe('12');
  });
  it('starts a new calculation when a digit follows =', () => {
    expect(type('2+2=7').expr).toBe('7');
  });
  it('shows Error for division by zero', () => {
    expect(type('5÷0=').result).toBe('Error');
  });
  it('flips the sign of the current number', () => {
    expect(type('5+3±').expr).toBe('5+−3');
  });
  it('clears with C', () => {
    expect(type('123C')).toEqual(initialState);
  });
});

describe('sum line', () => {
  it('shows the sum that gave the result', () => {
    expect(type('12+30=').prev).toBe('12+30 =');
  });
  it('clears when she types again', () => {
    expect(type('12+30=5').prev).toBe('');
  });
});
