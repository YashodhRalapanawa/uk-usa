import { describe, expect, it } from 'vitest';
import { LATE_PENALTIES } from '../src/config/late-penalties';
import {
  CURRENT_TAX_YEAR,
  getTaxYear,
  isPastYear,
  TAX_YEARS,
  taxYearIds,
  type TaxYear,
} from '../src/config/tax-years';

// These checks run for every year in the file, so mistakes in a newly added
// year show up straight away.
describe.each(Object.entries<TaxYear>(TAX_YEARS))('tax year %s', (id, year) => {
  it('has matching dates and labels', () => {
    const start = Number(id.slice(0, 4));
    expect(id).toBe(`${start}-${String(start + 1).slice(2)}`);
    expect(year.label).toBe(id.replace('-', '/'));
    expect(year.startDate).toBe(`${start}-04-06`);
    expect(year.endDate).toBe(`${start + 1}-04-05`);
    expect(year.paymentDeadline).toBe(`${start + 2}-01-31`);
    expect(year.secondPaymentOnAccountDeadline).toBe(`${start + 2}-07-31`);
  });

  it.each(['restOfUk', 'scotland'] as const)('has bands in order for %s', (region) => {
    const bands = year.incomeTaxBands[region];
    const limits = bands.map((band) => band.upTo ?? Infinity);
    expect(limits).toEqual([...limits].sort((a, b) => a - b));
    expect(new Set(limits).size).toBe(limits.length);
    expect(limits.at(-1)).toBe(Infinity);
    expect(bands.every((band) => Number.isInteger(band.ratePercent))).toBe(true);
  });

  it('only cites GOV.UK', () => {
    for (const source of Object.values(year.sources)) {
      expect(source.url).toMatch(/^https:\/\/www\.gov\.uk\//);
    }
  });
});

it('shows 2026/27 for now', () => {
  expect(CURRENT_TAX_YEAR).toBe('2026-27');
  expect(getTaxYear().label).toBe('2026/27');
});

it('offers the newest year first, and knows which are over', () => {
  expect(taxYearIds).toEqual(['2026-27', '2025-26']);
  expect(isPastYear(getTaxYear('2026-27'))).toBe(false);
  expect(isPastYear(getTaxYear('2025-26'))).toBe(true);
});

it('agrees with the late penalty calculator about 2025/26', () => {
  const { label, startDate, endDate, paymentDeadline } = getTaxYear('2025-26');
  expect(LATE_PENALTIES).toMatchObject({ label, startDate, endDate, deadline: paymentDeadline });
});
