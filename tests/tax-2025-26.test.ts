import { describe, expect, it } from 'vitest';
import { getTaxYear } from '../src/config/tax-years';
import { calculateCis, calculateTax } from '../src/lib/tax';

// Worked out by hand from the 2025 to 2026 rates on GOV.UK.
const year = getTaxYear('2025-26');
const scotland = (income: number) => calculateTax({ income, expenses: 0, region: 'scotland' }, year);
const restOfUk = (income: number) => calculateTax({ income, expenses: 0, region: 'restOfUk' }, year);

describe('2025/26 in Scotland', () => {
  it.each([
    // profit, Income Tax, National Insurance
    [12_570, 0, 0],
    // Top of the starter rate: 2,827 x 19%
    [15_397, 537.13, 169.62],
    [15_398, 537.33, 169.68],
    // Top of the basic rate: 537.13 + 12,094 x 20%
    [27_491, 2_955.93, 895.26],
    [27_492, 2_956.14, 895.32],
    // 2,955.93 + 2,509 x 21%
    [30_000, 3_482.82, 1_045.8],
    // Top of the intermediate rate: 2,955.93 + 16,171 x 21%
    [43_662, 6_351.84, 1_865.52],
    // 6,351.84 + 16,338 x 42%
    [60_000, 13_213.8, 2_456.6],
    // Allowance falls to 7,570: 6,351.84 + 31,338 x 42% + 40,000 x 45%
    [110_000, 37_513.8, 3_456.6],
  ])('on £%i profit', (profit, incomeTax, nationalInsurance) => {
    const result = scotland(profit);
    expect(result.incomeTax).toBe(incomeTax);
    expect(result.nationalInsurance).toBe(nationalInsurance);
  });

  it('is not the same as 2026/27', () => {
    const next = calculateTax({ income: 30_000, expenses: 0, region: 'scotland' }, getTaxYear('2026-27'));
    expect(scotland(30_000).total).not.toBe(next.total);
  });
});

describe('2025/26 in the rest of the UK', () => {
  it.each([
    [30_000, 4_531.8], // 17,430 x 26%
    [50_270, 9_802], // 37,700 x 26%
    [60_000, 13_888.6], // 9,802 + 9,730 x 42%
  ])('on £%i profit', (profit, total) => {
    expect(restOfUk(profit).total).toBe(total);
  });

  it('gives the same tax as 2026/27, because the rates did not change', () => {
    for (const income of [0, 12_571, 38_000, 50_271, 100_001, 125_141, 300_000]) {
      const input = { income, expenses: 0, region: 'restOfUk' as const };
      expect(calculateTax(input, year)).toEqual(calculateTax(input, getTaxYear('2026-27')));
    }
  });
});

it('works out a Scottish CIS refund for 2025/26', () => {
  const result = calculateCis(
    { income: 36_000, expenses: 6_000, deducted: 6_400, region: 'scotland' },
    year,
  );
  expect(result.balance).toBe(-1_871.38); // 4,528.62 - 6,400
});
