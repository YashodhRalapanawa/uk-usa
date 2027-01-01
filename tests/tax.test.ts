import { describe, expect, it } from 'vitest';
import { getTaxYear, type Region } from '../src/config/tax-years';
import { calculateTax, personalAllowanceFor } from '../src/lib/tax';

const year = getTaxYear('2026-27');
const forProfit = (profit: number, region: Region = 'restOfUk') =>
  calculateTax({ income: profit, expenses: 0, region }, year);

// Expected values are worked out by hand from the GOV.UK tables, not copied
// from the calculator's output.

describe('Income Tax, England, Wales and Northern Ireland 2026/27', () => {
  it.each([
    // profit, Income Tax
    [0, 0],
    [12_570, 0], //                top of Personal Allowance
    [12_571, 0.2], //              first £1 at 20%
    [50_270, 7_540], //            37,700 x 20%
    [50_271, 7_540.4], //          first £1 at 40%
    [100_000, 27_432], //          7,540 + 49,730 x 40%
    [100_002, 27_433.2], //        £2 more income, £1 less allowance: £3 x 40%
    [110_000, 33_432], //          allowance 7,570; 7,540 + 64,730 x 40%
    [125_140, 42_516], //          allowance 0; 7,540 + 87,440 x 40%
    [125_141, 42_516.45], //       first £1 at 45%
    [150_000, 53_703], //          42,516 + 24,860 x 45%
  ])('profit £%d gives £%d', (profit, tax) => {
    expect(forProfit(profit).incomeTax).toBe(tax);
  });
});

describe('Income Tax, Scotland 2026/27', () => {
  it.each([
    [12_570, 0],
    [12_571, 0.19], //             first £1 at 19%
    [16_537, 753.73], //           3,967 x 19%
    [16_538, 753.93], //           first £1 at 20%
    [29_526, 3_351.53], //         + 12,989 x 20%
    [29_527, 3_351.74], //         first £1 at 21%
    [30_000, 3_451.07], //         3,351.53 + 474 x 21%
    [43_662, 6_320.09], //         + 14,136 x 21%
    [43_663, 6_320.51], //         first £1 at 42%
    [75_000, 19_482.05], //        + 31,338 x 42%
    [75_001, 19_482.5], //         first £1 at 45%
    [100_000, 30_732.05], //       + 25,000 x 45%
    [110_000, 37_482.05], //       + 15,000 x 45% (10,000 income, 5,000 lost allowance)
    [125_140, 47_701.55], //       62,710 x 45% above 19,482.05
    [125_141, 47_702.03], //       first £1 at 48%
    [150_000, 59_634.35], //       + 24,860 x 48%
  ])('profit £%d gives £%d', (profit, tax) => {
    expect(forProfit(profit, 'scotland').incomeTax).toBe(tax);
  });
});

describe('Class 4 National Insurance 2026/27', () => {
  it.each([
    [7_105, 0],
    [12_570, 0],
    [12_571, 0.06],
    [30_000, 1_045.8], //          17,430 x 6%
    [50_270, 2_262], //            37,700 x 6%
    [50_271, 2_262.02],
    [110_000, 3_456.6], //         2,262 + 59,730 x 2%
    [125_140, 3_759.4], //         2,262 + 74,870 x 2%
  ])('profit £%d gives £%d in every part of the UK', (profit, ni) => {
    expect(forProfit(profit).nationalInsurance).toBe(ni);
    expect(forProfit(profit, 'scotland').nationalInsurance).toBe(ni);
  });
});

describe('Personal Allowance', () => {
  it.each([
    [0, 12_570],
    [100_000, 12_570],
    [100_001, 12_570], // part-pound rounds up
    [100_002, 12_569],
    [110_000, 7_570],
    [125_138, 1],
    [125_140, 0],
    [1_000_000, 0],
  ])('income £%d leaves £%d', (income, allowance) => {
    expect(personalAllowanceFor(income, year)).toBe(allowance);
  });
});

describe('whole results', () => {
  it('matches the worked example agreed for England', () => {
    expect(calculateTax({ income: 38_000, expenses: 8_000, region: 'restOfUk' }, year)).toEqual({
      profit: 30_000,
      personalAllowance: 12_570,
      taxableIncome: 17_430,
      incomeTax: 3_486,
      nationalInsurance: 1_045.8,
      total: 4_531.8,
      keep: 25_468.2,
      monthly: 377.65,
      possibleFirstBill: 6_797.7,
    });
  });

  it('matches the worked example agreed for Scotland', () => {
    const result = forProfit(30_000, 'scotland');
    expect(result.total).toBe(4_496.87);
    expect(result.monthly).toBe(374.74);
  });

  it('matches the worked example agreed for £110,000', () => {
    const result = forProfit(110_000);
    expect(result.total).toBe(36_888.6);
    expect(result.monthly).toBe(3_074.05);
  });

  it('taxes profit, not income', () => {
    const result = calculateTax({ income: 120_000, expenses: 90_000, region: 'restOfUk' }, year);
    expect(result).toEqual(forProfit(30_000));
  });

  it('gives a loss with nothing to pay', () => {
    const result = calculateTax({ income: 5_000, expenses: 8_000, region: 'scotland' }, year);
    expect(result).toMatchObject({
      profit: -3_000,
      incomeTax: 0,
      nationalInsurance: 0,
      total: 0,
      keep: -3_000,
      monthly: 0,
      possibleFirstBill: null,
    });
  });

  it('handles pence without floating point drift', () => {
    const result = calculateTax({ income: 20_000.3, expenses: 0.1, region: 'restOfUk' }, year);
    expect(result.profit).toBe(20_000.2);
    expect(result.incomeTax).toBe(1_486.04);
  });

  it('handles very large amounts', () => {
    // 42,516 + (1,000,000,000 - 125,140) x 45%
    expect(forProfit(1_000_000_000).incomeTax).toBe(449_986_203);
  });

  it('always saves enough over 12 months', () => {
    for (let profit = 0; profit <= 200_000; profit += 137) {
      const { monthly, total } = forProfit(profit, 'scotland');
      expect(Math.round(monthly * 1200)).toBeGreaterThanOrEqual(Math.round(total * 100));
    }
  });

  it.each([-1, NaN, Infinity])('refuses %d', (income) => {
    expect(() => calculateTax({ income, expenses: 0, region: 'restOfUk' }, year)).toThrow(RangeError);
  });
});

describe('payments on account', () => {
  it('starts when the bill reaches £1,000', () => {
    // Each £1 of profit above 12,570 costs 26p, so £16,416 gives £999.96.
    expect(forProfit(16_416).total).toBe(999.96);
    expect(forProfit(16_416).possibleFirstBill).toBeNull();
    // £3,846.16 x 20% + x 6% = 769.23 + 230.77
    expect(forProfit(16_416.16).total).toBe(1_000);
    expect(forProfit(16_416.16).possibleFirstBill).toBe(1_500);
  });
});
