/**
 * Every tax rate and threshold the site uses lives in this file.
 *
 * To add a new tax year (for example 2027/28):
 *   1. Look up each figure on the GOV.UK pages listed in `sources`.
 *   2. Copy the 2026-27 entry below, change its key to '2027-28' and update
 *      every value, including `lastChecked` and `paymentDeadline`.
 *   3. Add worked examples for the new year in tests/.
 *   4. Change CURRENT_TAX_YEAR when the site should switch over, and remove the
 *      oldest year once its return is no longer worth offering.
 * The calculators, page text and rate tables all read from here. People can
 * choose any year in TAX_YEARS on the tax and CIS calculators.
 */

export type Region = 'restOfUk' | 'scotland';

export interface TaxBand {
  name: string;
  /** Whole-number percentage, e.g. 20 for 20%. */
  ratePercent: number;
  /**
   * Top of the band in pounds of income AFTER the Personal Allowance.
   * null means there is no upper limit.
   */
  upTo: number | null;
}

export interface Source {
  title: string;
  url: string;
}

export interface TaxYear {
  /** How the year is shown to visitors, e.g. 2026/27. */
  label: string;
  startDate: string;
  endDate: string;
  /** Self Assessment payment deadline for this tax year. */
  paymentDeadline: string;
  /** When the second payment on account towards the next year is due. */
  secondPaymentOnAccountDeadline: string;
  /** The day the figures were last compared with GOV.UK. */
  lastChecked: string;
  personalAllowance: number;
  /** The allowance falls by £1 for every £2 of income above this. */
  personalAllowanceIncomeLimit: number;
  incomeTaxBands: Record<Region, TaxBand[]>;
  class4: {
    lowerProfitsLimit: number;
    upperProfitsLimit: number;
    mainRatePercent: number;
    upperRatePercent: number;
  };
  /** Not charged: only used to explain voluntary contributions. */
  class2: {
    smallProfitsThreshold: number;
    voluntaryWeeklyRate: number;
  };
  tradingAllowance: number;
  /** Payments on account are not needed when the last bill was below this. */
  paymentsOnAccountMinimumBill: number;
  /** Nor when more than this share of the tax was already taken, e.g. by CIS. */
  paymentsOnAccountMaximumPaidPercent: number;
  /** VAT registration is needed when 12 months' turnover goes over this. */
  vatRegistrationThreshold: number;
  /**
   * Making Tax Digital for Income Tax. Self-employed and property income over
   * incomeThreshold in THIS tax year means using it from startDate.
   */
  makingTaxDigital: {
    incomeThreshold: number;
    startDate: string;
    /** The same test for earlier tax years, oldest first. */
    earlierYears: { label: string; incomeThreshold: number; startDate: string }[];
  };
  cis: {
    registeredPercent: number;
    unregisteredPercent: number;
  };
  sources: Record<
    | 'incomeTax'
    | 'incomeTaxBands'
    | 'scotland'
    | 'nationalInsurance'
    | 'nationalInsuranceBands'
    | 'paymentsOnAccount'
    | 'paymentsOnAccountRules'
    | 'paymentsOnAccountWorksheet'
    | 'cis'
    | 'cisGetPaid'
    | 'cisClaimBack'
    | 'tradingAllowance'
    | 'expenses'
    | 'statePensionAge'
    | 'vat'
    | 'makingTaxDigital'
    | 'deadlines',
    Source
  >;
}

/** Used by every year. A year can replace any of these with its own page. */
const SOURCES: TaxYear['sources'] = {
  incomeTax: {
    title: 'Income Tax rates and Personal Allowances',
    url: 'https://www.gov.uk/income-tax-rates',
  },
  incomeTaxBands: {
    title: 'Income Tax rates and allowances for current and previous tax years',
    url: 'https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past',
  },
  scotland: {
    title: 'Income Tax in Scotland',
    url: 'https://www.gov.uk/scottish-income-tax',
  },
  nationalInsurance: {
    title: 'Self-employed National Insurance rates',
    url: 'https://www.gov.uk/self-employed-national-insurance-rates',
  },
  nationalInsuranceBands: {
    title: 'Rates and allowances: National Insurance contributions',
    url: 'https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions',
  },
  paymentsOnAccount: {
    title: 'Understand your Self Assessment tax bill: payments on account',
    url: 'https://www.gov.uk/understand-self-assessment-bill/payments-on-account',
  },
  paymentsOnAccountRules: {
    title: 'HMRC manual: how payments on account are worked out',
    url: 'https://www.gov.uk/hmrc-internal-manuals/self-assessment-manual/sam1010',
  },
  paymentsOnAccountWorksheet: {
    title: 'HMRC tax calculation notes (SA110), with the payments on account worksheet',
    url: 'https://www.gov.uk/government/publications/self-assessment-tax-calculation-summary-sa110',
  },
  cis: {
    title: 'What you must do as a CIS subcontractor',
    url: 'https://www.gov.uk/what-you-must-do-as-a-cis-subcontractor',
  },
  cisGetPaid: {
    title: 'CIS subcontractors: get paid',
    url: 'https://www.gov.uk/what-you-must-do-as-a-cis-subcontractor/get-paid',
  },
  cisClaimBack: {
    title: 'CIS subcontractors: pay tax and claim back deductions',
    url: 'https://www.gov.uk/what-you-must-do-as-a-cis-subcontractor/pay-tax-and-claim-back-deductions',
  },
  tradingAllowance: {
    title: 'Tax-free allowances on property and trading income',
    url: 'https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income',
  },
  expenses: {
    title: "Expenses if you're self-employed",
    url: 'https://www.gov.uk/expenses-if-youre-self-employed',
  },
  statePensionAge: {
    title: 'National Insurance and tax after State Pension age',
    url: 'https://www.gov.uk/tax-national-insurance-after-state-pension-age',
  },
  vat: {
    title: 'Register for VAT: when to register',
    url: 'https://www.gov.uk/register-for-vat',
  },
  makingTaxDigital: {
    title: 'Find out if and when you need to use Making Tax Digital for Income Tax',
    url: 'https://www.gov.uk/guidance/check-if-youre-eligible-for-making-tax-digital-for-income-tax',
  },
  deadlines: {
    title: 'Self Assessment tax returns: deadlines',
    url: 'https://www.gov.uk/self-assessment-tax-returns/deadlines',
  },
};

export const TAX_YEARS = {
  '2026-27': {
    label: '2026/27',
    startDate: '2026-04-06',
    endDate: '2027-04-05',
    paymentDeadline: '2028-01-31',
    secondPaymentOnAccountDeadline: '2028-07-31',
    lastChecked: '2027-01-01',
    personalAllowance: 12_570,
    personalAllowanceIncomeLimit: 100_000,
    incomeTaxBands: {
      restOfUk: [
        { name: 'Basic rate', ratePercent: 20, upTo: 37_700 },
        { name: 'Higher rate', ratePercent: 40, upTo: 125_140 },
        { name: 'Additional rate', ratePercent: 45, upTo: null },
      ],
      scotland: [
        { name: 'Starter rate', ratePercent: 19, upTo: 3_967 },
        { name: 'Basic rate', ratePercent: 20, upTo: 16_956 },
        { name: 'Intermediate rate', ratePercent: 21, upTo: 31_092 },
        { name: 'Higher rate', ratePercent: 42, upTo: 62_430 },
        { name: 'Advanced rate', ratePercent: 45, upTo: 125_140 },
        { name: 'Top rate', ratePercent: 48, upTo: null },
      ],
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRatePercent: 6,
      upperRatePercent: 2,
    },
    class2: {
      smallProfitsThreshold: 7_105,
      voluntaryWeeklyRate: 3.65,
    },
    tradingAllowance: 1_000,
    paymentsOnAccountMinimumBill: 1_000,
    paymentsOnAccountMaximumPaidPercent: 80,
    vatRegistrationThreshold: 90_000,
    makingTaxDigital: {
      incomeThreshold: 20_000,
      startDate: '2028-04-06',
      earlierYears: [
        { label: '2024/25', incomeThreshold: 50_000, startDate: '2026-04-06' },
        { label: '2025/26', incomeThreshold: 30_000, startDate: '2027-04-06' },
      ],
    },
    cis: {
      registeredPercent: 20,
      unregisteredPercent: 30,
    },
    sources: SOURCES,
  },
  '2025-26': {
    label: '2025/26',
    startDate: '2025-04-06',
    endDate: '2026-04-05',
    paymentDeadline: '2027-01-31',
    secondPaymentOnAccountDeadline: '2027-07-31',
    lastChecked: '2027-01-01',
    personalAllowance: 12_570,
    personalAllowanceIncomeLimit: 100_000,
    incomeTaxBands: {
      restOfUk: [
        { name: 'Basic rate', ratePercent: 20, upTo: 37_700 },
        { name: 'Higher rate', ratePercent: 40, upTo: 125_140 },
        { name: 'Additional rate', ratePercent: 45, upTo: null },
      ],
      scotland: [
        { name: 'Starter rate', ratePercent: 19, upTo: 2_827 },
        { name: 'Basic rate', ratePercent: 20, upTo: 14_921 },
        { name: 'Intermediate rate', ratePercent: 21, upTo: 31_092 },
        { name: 'Higher rate', ratePercent: 42, upTo: 62_430 },
        { name: 'Advanced rate', ratePercent: 45, upTo: 125_140 },
        { name: 'Top rate', ratePercent: 48, upTo: null },
      ],
    },
    class4: {
      lowerProfitsLimit: 12_570,
      upperProfitsLimit: 50_270,
      mainRatePercent: 6,
      upperRatePercent: 2,
    },
    class2: {
      smallProfitsThreshold: 6_845,
      voluntaryWeeklyRate: 3.5,
    },
    tradingAllowance: 1_000,
    paymentsOnAccountMinimumBill: 1_000,
    paymentsOnAccountMaximumPaidPercent: 80,
    vatRegistrationThreshold: 90_000,
    makingTaxDigital: {
      incomeThreshold: 30_000,
      startDate: '2027-04-06',
      earlierYears: [{ label: '2024/25', incomeThreshold: 50_000, startDate: '2026-04-06' }],
    },
    cis: {
      registeredPercent: 20,
      unregisteredPercent: 30,
    },
    sources: {
      ...SOURCES,
      incomeTax: {
        title: 'Income Tax rates and Personal Allowances: previous tax years',
        url: 'https://www.gov.uk/income-tax-rates/previous-tax-years',
      },
      scotland: {
        title: 'Income Tax in Scotland: 2025 to 2026 tax year',
        url: 'https://www.gov.uk/scottish-income-tax/2025-to-2026-tax-year',
      },
    },
  },
} satisfies Record<string, TaxYear>;

export type TaxYearId = keyof typeof TAX_YEARS;

export const CURRENT_TAX_YEAR: TaxYearId = '2026-27';

export function getTaxYear(id: TaxYearId = CURRENT_TAX_YEAR): TaxYear {
  return TAX_YEARS[id];
}

/** Every year people can choose, newest first. */
export const taxYearIds = (Object.keys(TAX_YEARS) as TaxYearId[]).sort().reverse();

/** Whether a year is over, so people want the bill and not a monthly amount. */
export const isPastYear = (year: TaxYear) => year.startDate < getTaxYear().startDate;
