import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, MAX_AMOUNT, parseMoney } from '../src/lib/money';

describe('parseMoney', () => {
  it.each([
    ['45000', 45_000],
    ['45,000', 45_000],
    ['£45,000.50', 45_000.5],
    [' £ 1,234,567.89 ', 1_234_567.89],
    ['0', 0],
    ['-0', 0],
    [String(MAX_AMOUNT), MAX_AMOUNT],
  ])('reads %j', (text, value) => {
    expect(parseMoney(text)).toEqual({ ok: true, value });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['£', 'empty'],
    ['-500', 'negative'],
    ['£-500', 'negative'],
    ['-£500', 'negative'],
    ['abc', 'invalid'],
    ['45k', 'invalid'],
    ['45,50', 'invalid'],
    ['1.2.3', 'invalid'],
    ['1e9', 'invalid'],
    ['Infinity', 'invalid'],
    ['1000000001', 'tooLarge'],
    ['9'.repeat(400), 'tooLarge'],
  ])('questions %j as %s', (text, reason) => {
    expect(parseMoney(text)).toEqual({ ok: false, reason });
  });
});

describe('formatting', () => {
  it('shows pounds and pence', () => {
    expect(formatMoney(4531.8)).toBe('£4,531.80');
  });
  it('shows UK dates', () => {
    expect(formatDate('2028-01-31')).toBe('31 January 2028');
  });
});
