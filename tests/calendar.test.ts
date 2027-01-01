import { describe, expect, it } from 'vitest';
import { QUARTERLY_DATES, TAX_DATES } from '../src/config/tax-dates';
import { getTaxYear } from '../src/config/tax-years';
import { createCalendar } from '../src/lib/calendar';

const make = (dates = TAX_DATES) =>
  createCalendar({ name: 'TaxTin', host: 'example.test', dates, updated: '2027-01-01' });

describe('tax dates', () => {
  it.each([
    ['main dates', TAX_DATES],
    ['quarterly dates', QUARTERLY_DATES],
  ])('%s are real, in order and from GOV.UK', (_, dates) => {
    const days = dates.map(({ date }) => date);
    expect(days).toEqual([...days].sort());
    for (const { date, source } of dates) {
      expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(date);
      expect(source).toMatch(/^https:\/\/www\.gov\.uk\//);
    }
  });

  it('agree with the tax year settings', () => {
    const year = getTaxYear('2026-27');
    const days = TAX_DATES.map(({ date }) => date);
    expect(days).toContain(year.endDate);
    expect(days).toContain(year.paymentDeadline);
  });
});

describe('createCalendar', () => {
  it('makes one all-day event for each date, ending the next day', () => {
    const file = make();
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(TAX_DATES.length);
    expect(file).toContain('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201\r\n');
    expect(file.match(/TRIGGER:-P14D/g)).toHaveLength(TAX_DATES.length);
  });

  it('follows the line rules calendar apps expect', () => {
    const file = make();
    expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    for (const line of file.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });

  it('keeps commas and text intact when unfolded', () => {
    const unfolded = make().replaceAll('\r\n ', '');
    expect(unfolded).toContain('Get your income\\, receipts and CIS statements together');
  });

  it('gives every event a different id', () => {
    const ids = make().replaceAll('\r\n ', '').match(/^UID:.*$/gm)!;
    expect(new Set(ids).size).toBe(ids.length);
  });
});
