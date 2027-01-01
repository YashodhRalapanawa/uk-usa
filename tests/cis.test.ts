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
    expect(result.paymentsOnAccount.status).toBe('nothingOwed');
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
  });

  it('gives the ordinary bill when nothing was deducted', () => {
    const result = cis(38_000, 8_000, 0);
    expect(result.balance).toBe(4_531.8);
    expect(result.paymentsOnAccount).toMatchObject({ firstBill: result.possibleFirstBill });
  });

  it('can come out exactly even', () => {
    const result = cis(30_000, 0, 4_531.8);
    expect(result.balance).toBe(0);
    expect(result.paymentsOnAccount.status).toBe('nothingOwed');
  });

  it('works above £100,000', () => {
    // 36,888.60 - 20% of 110,000
    expect(cis(110_000, 0, 22_000).balance).toBe(14_888.6);
  });
});

describe('payments on account after CIS', () => {
  const poa = (...args: Parameters<typeof cis>) => cis(...args).paymentsOnAccount;

  it('gives both payments and the possible first bill', () => {
    // Owes 2,091.80, so two payments of 1,045.90.
    expect(poa(40_000, 4_000, 4_000)).toEqual({
      status: 'apply',
      firstPayment: 1_045.9,
      secondPayment: 1_045.9,
      firstBill: 3_137.7,
    });
  });

  it('puts an odd penny on the second payment, as HMRC does', () => {
    // Tax on 30,000 in Scotland is 4,496.87, with nothing deducted.
    expect(poa(30_000, 0, 0, true)).toEqual({
      status: 'apply',
      firstPayment: 2_248.43,
      secondPayment: 2_248.44,
      firstBill: 6_745.3,
    });
  });

  it('starts at exactly £1,000 left to pay', () => {
    // Tax on 30,000 is 4,531.80. Both of these are under the 80% limit.
    expect(poa(30_000, 0, 3_531.81).status).toBe('belowMinimum'); // 999.99 left
    expect(poa(30_000, 0, 3_531.8)).toMatchObject({ status: 'apply', firstBill: 1_500 });
  });

  it('measures the £1,000 after CIS, not before', () => {
    // The full bill is 4,531.80, but only 931.80 is left.
    expect(poa(30_000, 0, 3_600).status).toBe('belowMinimum');
  });

  it('stops when more than 80% was deducted at source', () => {
    // Tax on 110,000 is 36,888.60, and 80% of that is 29,510.88. More than
    // £1,000 is still owed either way.
    expect(poa(110_000, 0, 29_510.88)).toMatchObject({ status: 'apply', firstBill: 11_066.58 });
    expect(poa(110_000, 0, 29_510.89).status).toBe('mostlyPaidByCis');
  });

  it('counts National Insurance in the 80% test', () => {
    // On 110,000, Income Tax is 33,432 and National Insurance 3,456.60. 27,000
    // is 80.8% of the Income Tax alone, but only 73.2% of both together.
    expect(poa(110_000, 0, 27_000).status).toBe('apply');
  });

  it.each([
    ['a refund', 36_000, 6_000, 6_400],
    ['an exact match', 30_000, 0, 4_531.8],
    ['a loss', 10_000, 12_000, 0],
  ])('does not apply to %s', (_, income, expenses, deducted) => {
    expect(poa(income, expenses, deducted).status).toBe('nothingOwed');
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
