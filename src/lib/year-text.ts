import type { TaxYear } from '../config/tax-years';
import { formatDate, formatPounds } from './money';

/**
 * Words on a page that depend on the chosen tax year. <YearText> writes them
 * into the page, and setUpTaxYears() in scripts/form.ts changes them.
 */
export const yearText = {
  label: (year: TaxYear) => year.label,
  dates: (year: TaxYear) => `${formatDate(year.startDate)} to ${formatDate(year.endDate)}`,
  paymentDeadline: (year: TaxYear) => formatDate(year.paymentDeadline),
  mtdThreshold: (year: TaxYear) => formatPounds(year.makingTaxDigital.incomeThreshold),
  mtdStart: (year: TaxYear) => formatDate(year.makingTaxDigital.startDate),
};

export type YearField = keyof typeof yearText;
