import type { Region, TaxYear } from '../config/tax-years';
import { calculateTax, type TaxResult } from './tax';

const WEEKS_IN_YEAR = 52;

export interface WorkPattern {
  daysPerWeek: number;
  /** Holidays, sickness and weeks without work. */
  weeksOff: number;
  /** Yearly business costs, in pounds. */
  costs: number;
  region: Region;
}

export interface DayRateResult {
  dayRate: number;
  daysWorked: number;
  /** Yearly income from the day rate, before costs. */
  income: number;
  tax: TaxResult;
  /** Left each month after costs and tax. Negative when costs are too high. */
  keepMonthly: number;
}

export function calculateDayRate(
  dayRate: number,
  { daysPerWeek, weeksOff, costs, region }: WorkPattern,
  year: TaxYear,
): DayRateResult {
  const daysWorked = daysPerWeek * (WEEKS_IN_YEAR - weeksOff);
  const income = Math.round(dayRate * daysWorked * 100) / 100;
  const tax = calculateTax({ income, expenses: costs, region }, year);
  return {
    dayRate,
    daysWorked,
    income,
    tax,
    // Rounded down, so it never promises more than there is.
    keepMonthly: Math.floor(Math.round(tax.keep * 100) / 12) / 100,
  };
}

/** The lowest whole-pound day rate that leaves at least this much each month. */
export function findDayRate(keepMonthly: number, pattern: WorkPattern, year: TaxYear): DayRateResult {
  const keeps = (rate: number) => calculateDayRate(rate, pattern, year);
  const isEnough = (rate: number) => keeps(rate).keepMonthly >= keepMonthly;

  let high = 1;
  while (!isEnough(high)) high *= 2;
  let low = 0;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (isEnough(middle)) high = middle;
    else low = middle;
  }
  return keeps(high);
}

/** The same work at a few rates either side, to help compare prices. */
export function compareDayRates(
  dayRate: number,
  pattern: WorkPattern,
  year: TaxYear,
): DayRateResult[] {
  // Steps of about 10%, rounded to £5.
  const step = Math.max(5, Math.round(dayRate / 50) * 5);
  return [-2, -1, 0, 1, 2]
    .map((steps) => dayRate + steps * step)
    .filter((rate) => rate > 0)
    .map((rate) => calculateDayRate(rate, pattern, year));
}
