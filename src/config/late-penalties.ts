/**
 * Penalties and interest for a late Self Assessment return or payment.
 *
 * These are the rules for the 2025/26 return, due 31 January 2027. They do NOT
 * fit every later year: the 2026/27 return of people who had to use Making Tax
 * Digital from April 2026 follows new rules, and everyone does from 2027/28.
 *
 * Check `interestRates` whenever the Bank of England changes its base rate, and
 * add the new rate to the end of the list with the date it starts.
 */

export const LATE_PENALTIES = {
  label: '2025/26',
  startDate: '2025-04-06',
  endDate: '2026-04-05',
  /** Last day to send the return online and pay. */
  deadline: '2027-01-31',
  /** Last day for a paper return. */
  paperDeadline: '2026-10-31',
  lastChecked: '2027-01-01',
  lateReturn: {
    fixedPenalty: 100,
    dailyPenalty: 10,
    dailyMaximumDays: 90,
    /** Months after the day the return first became late. */
    dailyStartsAfterMonths: 3,
    furtherAfterMonths: [6, 12],
    /** The further penalty is this share of the tax, or the minimum if higher. */
    furtherPercent: 5,
    furtherMinimum: 300,
  },
  latePayment: {
    percent: 5,
    /** The first penalty is charged on tax still unpaid after this many days. */
    daysAllowed: 30,
    /** Months after the first penalty. */
    furtherAfterMonths: [5, 11],
  },
  /** Yearly late payment interest, oldest first. */
  interestRates: [{ from: '2026-11-24', percent: 8 }],
  sources: {
    penalties: {
      title: 'Self Assessment tax returns: penalties',
      url: 'https://www.gov.uk/self-assessment-tax-returns/penalties',
    },
    estimator: {
      title: 'Estimate your penalty for late Self Assessment tax returns and payments',
      url: 'https://www.gov.uk/estimate-self-assessment-penalties',
    },
    returnDates: {
      title: 'HMRC manual: penalties for a late tax return',
      url: 'https://www.gov.uk/hmrc-internal-manuals/self-assessment-legal-framework/salf208a',
    },
    paymentDates: {
      title: 'HMRC manual: penalties for paying late',
      url: 'https://www.gov.uk/hmrc-internal-manuals/self-assessment-legal-framework/salf308a',
    },
    interest: {
      title: 'HMRC interest rates for late and early payments',
      url: 'https://www.gov.uk/government/publications/rates-and-allowances-hmrc-interest-rates-for-late-and-early-payments/rates-and-allowances-hmrc-interest-rates',
    },
    makingTaxDigital: {
      title: 'Penalties for Making Tax Digital for Income Tax',
      url: 'https://www.gov.uk/guidance/penalties-for-making-tax-digital-for-income-tax',
    },
    volunteers: {
      title: 'Penalties for Making Tax Digital for Income Tax volunteers',
      url: 'https://www.gov.uk/guidance/penalties-for-income-tax-self-assessment-volunteers',
    },
    cannotPay: {
      title: 'If you cannot pay your tax bill on time',
      url: 'https://www.gov.uk/difficulties-paying-hmrc',
    },
    reasonableExcuse: {
      title: 'Reasonable excuses',
      url: 'https://www.gov.uk/tax-appeals/reasonable-excuses',
    },
  },
};

export type LatePenaltyRules = typeof LATE_PENALTIES;
