import type { LatePenaltyRules } from '../config/late-penalties';
import { addDays, addMonths, daysBetween } from './dates';

export interface LateReturn {
  /** ISO date the return was sent. */
  sentOn: string;
  /** Tax on the return after CIS and PAYE, before payments on account. */
  taxOnReturn: number;
}

export interface LatePayment {
  paidOn: string;
  /** What was still unpaid after the deadline. */
  unpaid: number;
}

export interface Charge {
  kind: 'returnFixed' | 'returnDaily' | 'returnFurther' | 'payment';
  /** ISO date the charge starts. */
  from: string;
  amount: number;
  /** How many days, for daily penalties. */
  days?: number;
}

export interface LatePenaltyResult {
  charges: Charge[];
  interest: number;
  interestDays: number;
  penalties: number;
  /** Penalties and interest together, without the tax itself. */
  extra: number;
  /** The next date each cost goes up if nothing has been done by then. */
  nextReturnCharge: string | null;
  nextPaymentCharge: string | null;
}

const toPence = (pounds: number) => Math.round(pounds * 100);
const percentOf = (pounds: number, percent: number) =>
  Math.round((toPence(pounds) * percent) / 100) / 100;

/** The days each kind of charge starts, worked out from the deadline. */
export function penaltyDates(rules: LatePenaltyRules) {
  const returnLate = addDays(rules.deadline, 1);
  const paymentLate = addDays(rules.deadline, rules.latePayment.daysAllowed + 1);
  const dailyFrom = addMonths(returnLate, rules.lateReturn.dailyStartsAfterMonths);
  return {
    returnLate,
    dailyFrom,
    dailyTo: addDays(dailyFrom, rules.lateReturn.dailyMaximumDays - 1),
    returnFurther: rules.lateReturn.furtherAfterMonths.map((months) => addMonths(returnLate, months)),
    payment: [
      paymentLate,
      ...rules.latePayment.furtherAfterMonths.map((months) => addMonths(paymentLate, months)),
    ],
  };
}

/** Simple interest for each day after the first late day, at that day's rate. */
function calculateInterest({ unpaid, paidOn }: LatePayment, rules: LatePenaltyRules) {
  // Counted the way GOV.UK's own estimator does.
  const start = addDays(rules.deadline, 1);
  const days = Math.max(0, daysBetween(start, paidOn));
  let percentDays = 0;
  rules.interestRates.forEach(({ from, percent }, index) => {
    const next = rules.interestRates[index + 1]?.from ?? paidOn;
    const first = from > start ? from : start;
    const last = next < paidOn ? next : paidOn;
    percentDays += percent * Math.max(0, daysBetween(first, last));
  });
  return { days, interest: Math.round((toPence(unpaid) * percentDays) / 36_500) / 100 };
}

/** Works out penalties and interest. Pass null for anything done on time. */
export function calculateLatePenalties(
  lateReturn: LateReturn | null,
  latePayment: LatePayment | null,
  rules: LatePenaltyRules,
): LatePenaltyResult {
  const amounts = [lateReturn?.taxOnReturn ?? 0, latePayment?.unpaid ?? 0];
  if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
    throw new RangeError('Amounts must be 0 or more');
  }
  const dates = penaltyDates(rules);
  const charges: Charge[] = [];

  if (lateReturn && lateReturn.sentOn >= dates.returnLate) {
    const { sentOn, taxOnReturn } = lateReturn;
    const { fixedPenalty, dailyPenalty, dailyMaximumDays, furtherPercent, furtherMinimum } =
      rules.lateReturn;
    charges.push({ kind: 'returnFixed', from: dates.returnLate, amount: fixedPenalty });
    if (sentOn >= dates.dailyFrom) {
      // The day the return arrives counts too.
      const days = Math.min(dailyMaximumDays, daysBetween(dates.dailyFrom, sentOn) + 1);
      charges.push({ kind: 'returnDaily', from: dates.dailyFrom, amount: days * dailyPenalty, days });
    }
    for (const from of dates.returnFurther) {
      if (sentOn < from) continue;
      const amount = Math.max(furtherMinimum, percentOf(taxOnReturn, furtherPercent));
      charges.push({ kind: 'returnFurther', from, amount });
    }
  }

  const owes = latePayment !== null && latePayment.unpaid > 0;
  if (owes) {
    for (const from of dates.payment) {
      if (latePayment.paidOn < from) continue;
      const amount = percentOf(latePayment.unpaid, rules.latePayment.percent);
      charges.push({ kind: 'payment', from, amount });
    }
  }
  const { days: interestDays, interest } = owes
    ? calculateInterest(latePayment, rules)
    : { days: 0, interest: 0 };

  const total = (values: number[]) => values.reduce((sum, value) => sum + toPence(value), 0) / 100;
  const penalties = total(charges.map(({ amount }) => amount));
  const after = (date: string, steps: string[]) => steps.find((step) => step > date) ?? null;
  return {
    charges,
    interest,
    interestDays,
    penalties,
    extra: total([penalties, interest]),
    nextReturnCharge:
      lateReturn && after(lateReturn.sentOn, [dates.dailyFrom, ...dates.returnFurther]),
    nextPaymentCharge: owes ? after(latePayment.paidOn, dates.payment) : null,
  };
}
