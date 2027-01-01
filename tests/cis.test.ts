import { describe, expect, it } from 'vitest';
import { getTaxYear } from '../src/config/tax-years';
import { calculateCis, calculateTax, estimateCisDeduction, perPeriod } from '../src/lib/tax';

const year = getTaxYear('2026-27');
const cis = (income: number, expenses: number, deducted: number, scotland = false) =>
  calculateCis(
    { income, expenses, deducted, region: scotland ? 'scotland' : 'restOfUk' },
    year,
  );

// Expected values are worked out by hand from the GOV.UK rates.

describe('CIS refunds', () => {
  it('matches the refund example agreed in the plan', () => {
    // Profit 30,000: 3,486 + 1,045.80 = 4,531.80. Deducted 20% of 32,000.
    const result = cis(36_000, 6_000, 6_400);
    expect(result.total).toBe(4_531.8);
    expect(result.balance).toBe(-1_868.2);
    expect(result.possibleFirstBillAfterCis).toBeNull();
  });

  it('uses Scottish rates', () => {
    // 4,496.87 - 6,400
    expect(cis(36_000, 6_000, 6_400, true).balance).toBe(-1_903.13);
  });

  it('gives everything back when profit is within the Personal Allowance', () => {
    expect(cis(12_570, 0, 2_514).balance).toBe(-2_514);
  });

  it('gives everything back after a loss', () => {
    const result = cis(10_000, 12_000, 2_000);
    expect(result.profit).toBe(-2_000);
    expect(result.balance).toBe(-2_000);
  });
});

describe('CIS amounts still owed', () => {
  it('matches the amount owed example agreed in the plan', () => {
    // Profit 36,000: 23,430 x 26% = 6,091.80
    const result = cis(40_000, 4_000, 4_000);
    expect(result.total).toBe(6_091.8);
    expect(result.balance).toBe(2_091.8);
    expect(result.possibleFirstBillAfterCis).toBe(3_137.7);
  });

  it('gives the ordinary bill when nothing was deducted', () => {
    const result = cis(38_000, 8_000, 0);
    expect(result.balance).toBe(4_531.8);
    expect(result.possibleFirstBillAfterCis).toBe(result.possibleFirstBill);
  });

  it('can come out exactly even', () => {
    const result = cis(30_000, 0, 4_531.8);
    expect(result.balance).toBe(0);
    expect(result.possibleFirstBillAfterCis).toBeNull();
  });

  it('works above £100,000', () => {
    // 36,888.60 - 20% of 110,000
    expect(cis(110_000, 0, 22_000).balance).toBe(14_888.6);
  });
});

describe('payments on account after CIS', () => {
  it('needs a balance of at least £1,000', () => {
    expect(cis(30_000, 0, 3_531.81).possibleFirstBillAfterCis).toBeNull(); // 999.99
    expect(cis(30_000, 0, 3_531.8).possibleFirstBillAfterCis).toBe(1_500); // 1,000
  });

  it('is not needed when more than 80% was already taken', () => {
    // Tax on 110,000 is 36,888.60, and 80% of that is 29,510.88.
    expect(cis(110_000, 0, 29_510.88).possibleFirstBillAfterCis).toBe(11_066.58);
    expect(cis(110_000, 0, 29_510.89).possibleFirstBillAfterCis).toBeNull();
  });
});

it.each([-1, NaN, Infinity])('refuses CIS deductions of %d', (deducted) => {
  expect(() => cis(30_000, 0, deducted)).toThrow(RangeError);
});

describe('estimating CIS deductions', () => {
  it.each([
    [32_000, 20, 6_400],
    [32_000, 30, 9_600],
    [0, 20, 0],
    [1_234.56, 20, 246.91],
  ])('£%d at %d%% is £%d', (pay, rate, deduction) => {
    expect(estimateCisDeduction(pay, rate)).toBe(deduction);
  });
});

describe('what you keep', () => {
  const keep = (income: number) =>
    calculateTax({ income, expenses: 0, region: 'restOfUk' }, year).keep;

  it.each([
    [0, 0],
    [12_570, 12_570],
    [30_000, 25_468.2],
    [110_000, 73_111.4], // 110,000 - 36,888.60
  ])('profit £%d keeps £%d', (profit, kept) => {
    expect(keep(profit)).toBe(kept);
  });

  it('splits a year into months and weeks', () => {
    expect(perPeriod(25_468.2, 'year')).toBe(25_468.2);
    expect(perPeriod(25_468.2, 'month')).toBe(2_122.35);
    expect(perPeriod(25_468.2, 'week')).toBe(489.77);
    expect(perPeriod(-3_000, 'month')).toBe(-250);
  });
});
