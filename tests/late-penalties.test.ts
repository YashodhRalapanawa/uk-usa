import { describe, expect, it } from 'vitest';
import { LATE_PENALTIES } from '../src/config/late-penalties';
import { addDays, addMonths, daysBetween, isDate } from '../src/lib/dates';
import { calculateLatePenalties, penaltyDates } from '../src/lib/late-penalties';

const rules = LATE_PENALTIES;
const late = (sentOn: string, taxOnReturn: number) =>
  calculateLatePenalties({ sentOn, taxOnReturn }, null, rules);
const unpaid = (paidOn: string, amount: number) =>
  calculateLatePenalties(null, { paidOn, unpaid: amount }, rules);

// Results from GOV.UK's estimator (estimate-self-assessment-penalties) for
// 2025/26 online returns, copied on 1 January 2027 using made-up figures.
// Sent, paid, tax bill, late return penalty, interest, late payment penalty.
const GOV_UK_RESULTS: [string, string, number, number, number, number][] = [
  ['2027-01-31', '2027-02-01', 20000, 0, 0, 0],
  ['2027-01-31', '2027-02-02', 20000, 0, 4.38, 0],
  ['2027-01-31', '2027-03-02', 20000, 0, 127.12, 0],
  ['2027-01-31', '2027-03-03', 20000, 0, 131.51, 1000],
  ['2027-01-31', '2027-03-04', 20000, 0, 135.89, 1000],
  ['2027-01-31', '2027-08-02', 20000, 0, 797.81, 1000],
  ['2027-01-31', '2027-08-03', 20000, 0, 802.19, 2000],
  ['2027-01-31', '2027-08-04', 20000, 0, 806.58, 2000],
  ['2027-01-31', '2028-02-02', 20000, 0, 1604.38, 2000],
  ['2027-01-31', '2028-02-03', 20000, 0, 1608.77, 3000],
  ['2027-01-31', '2028-02-04', 20000, 0, 1613.15, 3000],
  ['2027-06-15', '2027-06-15', 0, 560, 0, 0],
  ['2028-03-10', '2028-03-10', 4531.8, 1600, 400.29, 679.77],
  ['2027-02-01', '2027-02-01', 20000, 100, 0, 0],
  ['2027-03-15', '2027-05-15', 850, 100, 19.19, 42.5],
  ['2027-04-30', '2027-04-30', 20000, 100, 385.75, 1000],
  ['2027-05-01', '2027-05-01', 20000, 110, 390.14, 1000],
  ['2027-05-02', '2027-05-02', 20000, 120, 394.52, 1000],
  ['2027-07-28', '2027-07-28', 20000, 990, 775.89, 1000],
  ['2027-07-29', '2027-07-29', 20000, 1000, 780.27, 1000],
  ['2027-07-30', '2027-07-30', 20000, 1000, 784.66, 1000],
  ['2027-07-31', '2027-07-31', 20000, 1000, 789.04, 1000],
  ['2027-08-01', '2027-08-01', 20000, 2000, 793.42, 1000],
  ['2027-08-01', '2027-08-01', 3000, 1300, 119.01, 150],
  ['2027-12-25', '2028-02-29', 6000.01, 1300, 516.82, 900],
  ['2028-01-31', '2028-01-31', 20000, 2000, 1595.62, 2000],
  ['2028-02-01', '2028-02-01', 20000, 3000, 1600, 2000],
  ['2028-02-01', '2029-06-30', 12345.67, 2234.57, 2381.19, 1851.85],
  ['2028-02-02', '2028-02-02', 20000, 3000, 1604.38, 2000],
];

describe("GOV.UK's own estimates", () => {
  it.each(GOV_UK_RESULTS)('match when sent %s and paid %s on £%s', (sent, paid, tax, ...expected) => {
    const { charges, interest } = calculateLatePenalties(
      { sentOn: sent, taxOnReturn: tax },
      { paidOn: paid, unpaid: tax },
      rules,
    );
    const sum = (isPayment: boolean) =>
      charges
        .filter(({ kind }) => (kind === 'payment') === isPayment)
        .reduce((total, { amount }) => total + amount, 0);
    // Each penalty is rounded to the penny here, and GOV.UK rounds their total.
    expect(Math.abs(sum(false) - expected[0])).toBeLessThan(0.015);
    expect(interest).toBe(expected[1]);
    expect(Math.abs(sum(true) - expected[2])).toBeLessThan(0.015);
  });
});

describe('penalty dates', () => {
  it('match the dates in HMRC manuals', () => {
    expect(penaltyDates(rules)).toEqual({
      returnLate: '2027-02-01',
      dailyFrom: '2027-05-01',
      dailyTo: '2027-07-29',
      returnFurther: ['2027-08-01', '2028-02-01'],
      payment: ['2027-03-03', '2027-08-03', '2028-02-03'],
    });
  });
});

describe('a late return', () => {
  it('costs nothing when sent on the deadline', () => {
    expect(late('2027-01-31', 5_000).extra).toBe(0);
  });

  it('is charged even when there is no tax to pay', () => {
    // 100 + 900 + 300 + 300
    expect(late('2028-02-01', 0).penalties).toBe(1_600);
  });

  it('uses 5% only when that is more than £300', () => {
    expect(late('2027-08-01', 6_000).penalties).toBe(1_300);
    expect(late('2027-08-01', 6_000.2).penalties).toBe(1_300.01);
  });

  it('is based on the tax on the return, even when that tax was paid on time', () => {
    const result = late('2027-08-01', 10_000);
    expect(result.penalties).toBe(1_500); // 100 + 900 + 500
    expect(result.interest).toBe(0);
  });

  it('says when the cost next goes up', () => {
    expect(late('2027-02-10', 0).nextReturnCharge).toBe('2027-05-01');
    expect(late('2027-05-01', 0).nextReturnCharge).toBe('2027-08-01');
    expect(late('2028-02-01', 0).nextReturnCharge).toBeNull();
  });
});

describe('a late payment', () => {
  it('matches the example in the HMRC manual', () => {
    // SALF308A: 5% of 3,750 is 187.50 each time.
    expect(unpaid('2028-02-03', 3_750).charges.map(({ amount }) => amount)).toEqual([
      187.5, 187.5, 187.5,
    ]);
  });

  it('is charged on the unpaid part, not the whole bill', () => {
    const result = calculateLatePenalties(
      { sentOn: '2027-08-01', taxOnReturn: 10_000 },
      { paidOn: '2027-08-01', unpaid: 4_000 },
      rules,
    );
    // Return: 100 + 900 + 500. Payment: 200. Interest: 4,000 x 8% x 181 / 365.
    expect(result.penalties).toBe(1_700);
    expect(result.interest).toBe(158.68);
    expect(result.extra).toBe(1_858.68);
  });

  it('costs nothing when nothing was left to pay', () => {
    expect(unpaid('2029-01-01', 0)).toMatchObject({ extra: 0, interestDays: 0, nextPaymentCharge: null });
  });

  it('uses each interest rate for the days it applied', () => {
    const changed = {
      ...rules,
      interestRates: [
        { from: '2026-11-24', percent: 8 },
        { from: '2027-02-11', percent: 7.75 },
      ],
    };
    // 10 days at 8% and 20 days at 7.75% on 36,500 is 80 + 155.
    const result = calculateLatePenalties(null, { paidOn: '2027-03-03', unpaid: 36_500 }, changed);
    expect(result.interestDays).toBe(30);
    expect(result.interest).toBe(235);
  });

  it('copes with very large amounts', () => {
    expect(unpaid('2027-03-03', 1_000_000_000).penalties).toBe(50_000_000);
  });

  it('refuses amounts that make no sense', () => {
    expect(() => unpaid('2027-03-03', -1)).toThrow(RangeError);
    expect(() => late('2027-03-03', NaN)).toThrow(RangeError);
  });
});

describe('rules', () => {
  it('only link to GOV.UK', () => {
    for (const { url } of Object.values(rules.sources)) expect(url).toMatch(/^https:\/\/www\.gov\.uk\//);
  });
});

describe('date sums', () => {
  it('handles clock changes, leap years and year ends', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addMonths('2027-08-01', 6)).toBe('2028-02-01');
    expect(() => addMonths('2027-01-31', 1)).toThrow(RangeError);
  });

  it.each(['', '2027-02-30', '31/01/2027', '2027-2-1'])('does not accept "%s"', (value) => {
    expect(isDate(value)).toBe(false);
  });
  it('accepts a real date', () => expect(isDate('2028-02-29')).toBe(true));
});
