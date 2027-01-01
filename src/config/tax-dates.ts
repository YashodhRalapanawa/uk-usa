/**
 * Self Assessment dates shown on the Tax dates page and in the calendar files.
 * Check them against GOV.UK and move them on each year, after 31 January.
 */

const DEADLINES = 'https://www.gov.uk/self-assessment-tax-returns/deadlines';
const PAYMENTS_ON_ACCOUNT = 'https://www.gov.uk/understand-self-assessment-bill/payments-on-account';
export const QUARTERLY_UPDATES =
  'https://www.gov.uk/guidance/use-making-tax-digital-for-income-tax/send-quarterly-updates';

/** ISO date this list was last checked against GOV.UK. */
export const DATES_CHECKED = '2027-01-01';

export interface TaxDate {
  /** ISO date. */
  date: string;
  title: string;
  detail: string;
  source: string;
}

export const TAX_DATES: TaxDate[] = [
  {
    date: '2027-01-31',
    title: 'Send your 2025/26 tax return online and pay',
    detail:
      'The return and the money are both due by 11:59pm. Your first payment on account for 2026/27 is due too, if you need to make one.',
    source: DEADLINES,
  },
  {
    date: '2027-04-05',
    title: 'The 2026/27 tax year ends',
    detail: 'Get your income, receipts and CIS statements together while they are easy to find.',
    source: DEADLINES,
  },
  {
    date: '2027-04-06',
    title: 'You can send your 2026/27 tax return',
    detail: 'If CIS means you are due a refund, sending it early means you can get it sooner.',
    source: DEADLINES,
  },
  {
    date: '2027-07-31',
    title: 'Pay your second payment on account for 2026/27',
    detail: 'Only if you had to make payments on account. It is half of your last tax bill.',
    source: PAYMENTS_ON_ACCOUNT,
  },
  {
    date: '2027-10-05',
    title: 'Tell HMRC if you need to send a 2026/27 tax return',
    detail: 'For people who started in 2026/27 or have not sent a return before.',
    source: DEADLINES,
  },
  {
    date: '2027-10-31',
    title: 'Send a paper 2026/27 tax return',
    detail: 'Only if you send it on paper. HMRC must have it by 11:59pm.',
    source: DEADLINES,
  },
  {
    date: '2028-01-31',
    title: 'Send your 2026/27 tax return online and pay',
    detail:
      'The money you set aside for 2026/27 is due, plus your first payment on account for 2027/28 if you need to make one.',
    source: DEADLINES,
  },
];

const quarterlyDetail =
  'Send totals of your income and expenses for the tax year so far, using your Making Tax Digital software.';

/** Only for people already using Making Tax Digital for Income Tax. */
export const QUARTERLY_DATES: TaxDate[] = ['2027-02-07', '2027-05-07', '2027-08-07', '2027-11-07'].map(
  (date) => ({
    date,
    title: 'Send your Making Tax Digital quarterly update',
    detail: quarterlyDetail,
    source: QUARTERLY_UPDATES,
  }),
);
