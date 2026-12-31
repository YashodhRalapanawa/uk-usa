import type { Region, TaxBand, TaxYear } from '../config/tax-years';

export interface TaxInput {
  /** Yearly income before expenses, in pounds. */
  income: number;
  /** Yearly allowable expenses, in pounds. */
  expenses: number;
  region: Region;
}

export interface TaxResult {
  /** Negative when expenses are higher than income. */
  profit: number;
  personalAllowance: number;
  taxableIncome: number;
  incomeTax: number;
  nationalInsurance: number;
  total: number;
  /** Total divided by 12, rounded up to the next penny. */
  monthly: number;
  /**
   * What a first Self Assessment bill could come to: the total plus a first
   * payment on account of half as much again. null when the total is too low
   * for payments on account.
   */
  possibleFirstBill: number | null;
}

// Sums are done in whole pence with whole-number percentages, so there are no
// floating point rounding surprises.
const toPence = (pounds: number) => Math.round(pounds * 100);
const toPounds = (pence: number) => pence / 100;

/** Personal Allowance in pounds for a given income, never below zero. */
export function personalAllowanceFor(income: number, year: TaxYear): number {
  const excess = Math.max(0, income - year.personalAllowanceIncomeLimit);
  // Part-pounds of allowance are rounded up, in the taxpayer's favour.
  return Math.max(0, Math.ceil(year.personalAllowance - excess / 2));
}

function taxAcrossBands(taxablePence: number, bands: readonly TaxBand[]): number {
  let hundredths = 0;
  let bandStart = 0;
  for (const band of bands) {
    const bandEnd = band.upTo === null ? Infinity : toPence(band.upTo);
    const inBand = Math.min(taxablePence, bandEnd) - bandStart;
    if (inBand <= 0) break;
    hundredths += inBand * band.ratePercent;
    bandStart = bandEnd;
  }
  return Math.round(hundredths / 100);
}

export function calculateTax(input: TaxInput, year: TaxYear): TaxResult {
  const { income, expenses, region } = input;
  if (![income, expenses].every((n) => Number.isFinite(n) && n >= 0)) {
    throw new RangeError('Income and expenses must be zero or more');
  }

  const profitPence = toPence(income) - toPence(expenses);
  const chargeablePence = Math.max(0, profitPence);

  const personalAllowance = personalAllowanceFor(toPounds(chargeablePence), year);
  const taxablePence = Math.max(0, chargeablePence - toPence(personalAllowance));
  const incomeTaxPence = taxAcrossBands(taxablePence, year.incomeTaxBands[region]);

  const { class4 } = year;
  const nationalInsurancePence = taxAcrossBands(chargeablePence, [
    { name: 'Below lower limit', ratePercent: 0, upTo: class4.lowerProfitsLimit },
    { name: 'Main rate', ratePercent: class4.mainRatePercent, upTo: class4.upperProfitsLimit },
    { name: 'Upper rate', ratePercent: class4.upperRatePercent, upTo: null },
  ]);

  const totalPence = incomeTaxPence + nationalInsurancePence;
  const needsPaymentsOnAccount = totalPence >= toPence(year.paymentsOnAccountMinimumBill);

  return {
    profit: toPounds(profitPence),
    personalAllowance,
    taxableIncome: toPounds(taxablePence),
    incomeTax: toPounds(incomeTaxPence),
    nationalInsurance: toPounds(nationalInsurancePence),
    total: toPounds(totalPence),
    monthly: toPounds(Math.ceil(totalPence / 12)),
    possibleFirstBill: needsPaymentsOnAccount
      ? toPounds(totalPence + Math.round(totalPence / 2))
      : null,
  };
}
