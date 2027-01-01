import { SITE } from '../config/site';
import { getTaxYear } from '../config/tax-years';
import { calculateDayRate, compareDayRates, findDayRate, type WorkPattern } from '../lib/day-rate';
import { formatMoney, formatPounds } from '../lib/money';
import type { PdfBlock } from '../lib/pdf';
import {
  byId,
  readField,
  readNumber,
  setText,
  setUpCalculator,
  setUpPdfDownload,
  showError,
  showIncomeRules,
} from './form';

const HOURS_IN_DAY = 8;
const MAX_MONTHLY = 1_000_000;
const MAX_DAY_RATE = 100_000;

const year = getTaxYear();
const form = byId<HTMLFormElement>('calculator');
const target = byId<HTMLInputElement>('target');
const rate = byId<HTMLInputElement>('rate');
const days = byId<HTMLInputElement>('days');
const weeksOff = byId<HTMLInputElement>('weeks-off');
const costs = byId<HTMLInputElement>('costs');
const scotland = byId<HTMLInputElement>('scotland');
const modes = form.querySelectorAll<HTMLInputElement>('input[name="mode"]');

const mode = () => (form.querySelector<HTMLInputElement>('input[name="mode"]:checked')!.value);
/** £184, or £150.50 when there are pence. */
const formatRate = (amount: number) =>
  Number.isInteger(amount) ? formatPounds(amount) : formatMoney(amount);

/** The result on the page, ready to save. null when there isn't one. */
let summary: PdfBlock[] | null = null;
/** The last answer, used to fill in the other question when people switch. */
let last: { dayRate: number; keepMonthly: number } | null = null;

/** Reads the amount for the chosen question, which must be more than 0. */
function readAmount(input: HTMLInputElement, emptyMessage: string, max: number): number | null {
  const value = readField(input, emptyMessage, max);
  if (value !== 0) return value;
  showError(input, 'Enter an amount above 0');
  return null;
}

function update(): string | null {
  summary = null;
  last = null;
  const isCharge = mode() === 'charge';
  const amount = isCharge
    ? readAmount(target, 'Enter how much you want to keep each month', MAX_MONTHLY)
    : readAmount(rate, 'Enter your day rate', MAX_DAY_RATE);
  const daysPerWeek = readNumber(days, { min: 0.5, max: 7, message: 'Enter between 0.5 and 7 days' });
  const weeks = readNumber(weeksOff, { min: 0, max: 51, message: 'Enter between 0 and 51 weeks' });
  const costsValue = readField(costs);
  if (amount === null || daysPerWeek === null || weeks === null || costsValue === null) return null;

  const pattern: WorkPattern = {
    daysPerWeek,
    weeksOff: weeks,
    costs: costsValue,
    region: scotland.checked ? 'scotland' : 'restOfUk',
  };
  const result = isCharge
    ? findDayRate(amount, pattern, year)
    : calculateDayRate(amount, pattern, year);
  const { dayRate, tax, keepMonthly } = result;
  last = { dayRate, keepMonthly };

  const isLoss = keepMonthly < 0;
  const daysText = `${result.daysWorked.toLocaleString('en-GB', { maximumFractionDigits: 2 })} days`;
  const hourly = `${formatMoney(dayRate / HOURS_IN_DAY)} an hour for an ${HOURS_IN_DAY}-hour day`;
  const label = isCharge
    ? 'Charge at least this much a day'
    : isLoss
      ? 'You would be short each month by'
      : 'You keep each month';
  const main = isCharge ? formatRate(dayRate) : formatMoney(Math.abs(keepMonthly));
  const detail = isCharge
    ? `That is about ${hourly}. It leaves you ${formatMoney(keepMonthly)} a month after costs and tax.`
    : isLoss
      ? `Your costs are higher than your income at ${formatRate(dayRate)} a day.`
      : `That is after costs and tax. Your rate is about ${hourly}.`;

  setText('out-label', `${label} for ${year.label}`);
  setText('out-main', main);
  setText('out-detail', detail);
  setText('out-days', daysText);
  setText('out-income', formatMoney(result.income));
  setText('out-costs', formatMoney(costsValue));
  setText('out-income-tax', formatMoney(tax.incomeTax));
  setText('out-ni', formatMoney(tax.nationalInsurance));
  setText('out-keep-label', isLoss ? 'You are short by' : 'You keep');
  setText('out-keep', formatMoney(Math.abs(tax.keep)));

  const comparison = compareDayRates(dayRate, pattern, year).map((option) => ({
    isCurrent: option.dayRate === dayRate,
    rate: formatRate(option.dayRate),
    keep: option.keepMonthly < 0 ? 'Costs not covered' : formatMoney(option.keepMonthly),
  }));
  byId('compare-rows').replaceChildren(
    ...comparison.map((option) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = option.rate;
      if (option.isCurrent) {
        row.className = 'is-current';
        const note = document.createElement('span');
        note.className = 'visually-hidden';
        note.textContent = ' (this result)';
        heading.append(note);
      }
      const cell = document.createElement('td');
      cell.dataset.period = '';
      cell.textContent = option.keep;
      row.append(heading, cell);
      return row;
    }),
  );

  const setAside = `Put away ${formatMoney(tax.monthly)} a month for ${year.label} tax. Your first bill can be higher if HMRC asks for a payment on account.`;
  byId('tax-reminder').hidden = tax.total === 0;
  setText('out-set-aside', setAside);

  summary = [
    {
      type: 'summary',
      label: `${label} for ${year.label}`,
      amount: main,
      note: detail,
      entered: [
        isCharge
          ? ['What you want to keep each month', formatMoney(amount)]
          : ['Your day rate', formatMoney(amount)],
        ['Paid days you work each week', String(daysPerWeek)],
        ['Weeks without paid work each year', String(weeks)],
        ['Yearly business costs', formatMoney(costsValue)],
        ['Where you live', scotland.checked ? 'Scotland' : 'England, Wales or Northern Ireland'],
      ],
    },
    {
      type: 'tablePair',
      tables: [
        {
          heading: `How it adds up for ${year.label}`,
          rows: [
            [`Income from ${daysText}`, formatMoney(result.income)],
            ['Business costs', formatMoney(costsValue)],
            ['Income Tax', formatMoney(tax.incomeTax)],
            ['National Insurance', formatMoney(tax.nationalInsurance)],
            [isLoss ? 'You are short by' : 'You keep', formatMoney(Math.abs(tax.keep))],
          ],
          highlightRow: 4,
        },
        {
          heading: 'If you charged more or less',
          header: ['Day rate', 'You keep each month'],
          rows: comparison.map((option) => [option.rate, option.keep]),
          highlightRow: comparison.findIndex((option) => option.isCurrent),
        },
      ],
    },
    ...(tax.total === 0
      ? []
      : ([{ type: 'note', title: 'Keep the tax separate', text: setAside }] satisfies PdfBlock[])),
    ...showIncomeRules(result.income, year),
  ];

  return `${label}, ${main}, for ${year.label}.`;
}

modes.forEach((radio) => {
  // Runs before the form's own input handler, so the other question is ready.
  radio.addEventListener('input', () => {
    const isCharge = mode() === 'charge';
    byId('target-field').hidden = !isCharge;
    byId('rate-field').hidden = isCharge;
    showError(target, '');
    showError(rate, '');
    if (!last) return;
    // Carry the answer over: the rate we suggested, or what that rate leaves.
    if (isCharge && last.keepMonthly > 0) target.value = String(last.keepMonthly);
    else if (!isCharge) rate.value = String(last.dayRate);
  });
});

setUpCalculator({ form, yearLabel: () => year.label, update });
setUpPdfDownload(
  () =>
    summary && {
      title: `Your ${year.label} day rate`,
      fileName: `${SITE.name}-day-rate-${year.label.replace('/', '-')}.pdf`.toLowerCase(),
      yearLabel: year.label,
      blocks: summary,
    },
);
