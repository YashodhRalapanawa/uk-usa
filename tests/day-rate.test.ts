import { describe, expect, it } from 'vitest';
import { getTaxYear } from '../src/config/tax-years';
import {
  calculateDayRate,
  compareDayRates,
  findDayRate,
  type WorkPattern,
} from '../src/lib/day-rate';

const year = getTaxYear('2026-27');
// 5 days x 46 weeks = 230 days
const usual: WorkPattern = { daysPerWeek: 5, weeksOff: 6, costs: 6_000, region: 'restOfUk' };

describe('what a day rate leaves', () => {
  it('matches a worked example', () => {
    // 200 x 230 = 46,000, less 6,000 costs = 40,000 profit.
    // Tax: 27,430 x 26% = 7,131.80. Keep 32,868.20, or 2,739.01 a month.
    const result = calculateDayRate(200, usual, year);
    expect(result.daysWorked).toBe(230);
    expect(result.income).toBe(46_000);
    expect(result.tax.total).toBe(7_131.8);
    expect(result.tax.keep).toBe(32_868.2);
    expect(result.keepMonthly).toBe(2_739.01);
  });

  it('handles part days and pence', () => {
    // 4.5 x 46 = 207 days at 150.50
    const result = calculateDayRate(150.5, { ...usual, daysPerWeek: 4.5 }, year);
    expect(result.daysWorked).toBe(207);
    expect(result.income).toBe(31_153.5);
  });

  it('goes below zero when costs are higher than income', () => {
    const result = calculateDayRate(20, usual, year); // 4,600 - 6,000
    expect(result.tax.keep).toBe(-1_400);
    expect(result.keepMonthly).toBe(-116.67);
  });
});

describe('finding a day rate', () => {
  it('matches a worked example', () => {
    // Keeping 30,000 needs about 36,124 profit, so 42,124 income over 230 days.
    // 183 a day keeps 29,974.80 a year and 184 keeps 30,145.00.
    const result = findDayRate(2_500, usual, year);
    expect(result.dayRate).toBe(184);
    expect(result.tax.keep).toBe(30_145);
    expect(calculateDayRate(183, usual, year).tax.keep).toBe(29_974.8);
  });

  it('covers costs even when nothing else is wanted', () => {
    expect(findDayRate(0.01, usual, year).dayRate).toBe(27); // 6,000 / 230 = 26.09
  });

  it.each(['restOfUk', 'scotland'] as const)('is always enough, and never £1 too much, in %s', (region) => {
    const pattern = { ...usual, region };
    for (let target = 50; target <= 12_000; target += 137) {
      const { dayRate, keepMonthly } = findDayRate(target, pattern, year);
      expect(keepMonthly).toBeGreaterThanOrEqual(target);
      expect(calculateDayRate(dayRate - 1, pattern, year).keepMonthly).toBeLessThan(target);
    }
  });

  it('copes with very large targets and very few days', () => {
    const pattern = { ...usual, daysPerWeek: 0.5, weeksOff: 51 };
    expect(findDayRate(100_000, pattern, year).keepMonthly).toBeGreaterThanOrEqual(100_000);
  });
});

describe('comparing day rates', () => {
  it('steps about 10% either side', () => {
    expect(compareDayRates(200, usual, year).map((r) => r.dayRate)).toEqual([160, 180, 200, 220, 240]);
  });
  it('leaves out rates of zero or less', () => {
    expect(compareDayRates(8, usual, year).map((r) => r.dayRate)).toEqual([3, 8, 13, 18]);
  });
});
