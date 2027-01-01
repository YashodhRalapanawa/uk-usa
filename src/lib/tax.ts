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
  /** Profit left after tax. Negative when there was a loss. */
  keep: number;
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

// HMRC puts any odd penny on the second payment on account (manual SAM1010).
const firstHalf = (pence: number) => Math.floor(pence / 2);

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
    keep: toPounds(profitPence - totalPence),
    monthly: toPounds(Math.ceil(totalPence / 12)),
    possibleFirstBill: needsPaymentsOnAccount
      ? toPounds(totalPence + firstHalf(totalPence))
      : null,
  };
}

/** Whether payments on account apply after CIS, and why not if they don't. */
export type PaymentsOnAccount =
  | { status: 'apply'; firstPayment: number; secondPayment: number; firstBill: number }
  | { status: 'nothingOwed' | 'belowMinimum' | 'mostlyPaidByCis' };

export interface CisResult extends TaxResult {
  /** CIS deductions already taken by contractors. */
  deducted: number;
  /** Above zero is still owed, below zero may be refunded. */
  balance: number;
  paymentsOnAccount: PaymentsOnAccount;
}

/**
 * Follows boxes A356 to A359 of HMRC's SA110 worksheet: none are due if the tax
 * left after deductions at source is under £1,000, or if more than 80% of Income
 * Tax and Class 4 National Insurance together was deducted at source.
 */
function paymentsOnAccountFor(
  totalPence: number,
  deductedPence: number,
  year: TaxYear,
): PaymentsOnAccount {
  const balancePence = totalPence - deductedPence;
  if (balancePence <= 0) return { status: 'nothingOwed' };
  if (deductedPence * 100 > totalPence * year.paymentsOnAccountMaximumPaidPercent) {
    return { status: 'mostlyPaidByCis' };
  }
  if (balancePence < toPence(year.paymentsOnAccountMinimumBill)) return { status: 'belowMinimum' };

  const first = firstHalf(balancePence);
  return {
    status: 'apply',
    firstPayment: toPounds(first),
    secondPayment: toPounds(balancePence - first),
    firstBill: toPounds(balancePence + first),
  };
}

/** Compares a year's tax with the CIS deductions already taken from pay. */
export function calculateCis(input: TaxInput & { deducted: number }, year: TaxYear): CisResult {
  const { deducted } = input;
  if (!Number.isFinite(deducted) || deducted < 0) {
    throw new RangeError('CIS deductions must be zero or more');
  }

  const tax = calculateTax(input, year);
  const totalPence = toPence(tax.total);
  const deductedPence = toPence(deducted);
  const balancePence = totalPence - deductedPence;

  return {
    ...tax,
    deducted: toPounds(deductedPence),
    balance: toPounds(balancePence),
    paymentsOnAccount: paymentsOnAccountFor(totalPence, deductedPence, year),
  };
}

/** What a contractor takes from CIS pay, leaving out materials and VAT. */
export function estimateCisDeduction(pay: number, ratePercent: number): number {
  return toPounds(Math.round((toPence(pay) * ratePercent) / 100));
}

export type Period = 'year' | 'month' | 'week';

/** Splits a yearly amount, to the nearest penny. */
export function perPeriod(yearly: number, period: Period): number {
  const parts = { year: 1, month: 12, week: 52 }[period];
  return toPounds(Math.round(toPence(yearly) / parts));
}
