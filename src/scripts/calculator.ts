import { SITE } from '../config/site';
import { getTaxYear } from '../config/tax-years';
import { formatMoney, formatPounds } from '../lib/money';
import { calculateTax, perPeriod, type Period } from '../lib/tax';
import type { PdfBlock } from '../lib/pdf';
import {
  byId,
  readField,
  setText,
  setUpCalculator,
  setUpPdfDownload,
  showIncomeRules,
} from './form';

const year = getTaxYear();
const income = byId<HTMLInputElement>('income');
const expenses = byId<HTMLInputElement>('expenses');
const scotland = byId<HTMLInputElement>('scotland');
const periods: Period[] = ['year', 'month', 'week'];

/** The result on the page, ready to save. null when there isn't one. */
let summary: PdfBlock[] | null = null;

function update(): string | null {
  summary = null;
  const incomeValue = readField(income, 'Enter your yearly income, or 0 if you had none');
  const expensesValue = readField(expenses);
  if (incomeValue === null || expensesValue === null) return null;

  const region = scotland.checked ? 'scotland' : 'restOfUk';
  const result = calculateTax({ income: incomeValue, expenses: expensesValue, region }, year);
  const isLoss = result.profit < 0;

  setText('out-monthly', formatMoney(result.monthly));

  setText('out-profit-label', isLoss ? 'Loss' : 'Profit');
  byId('row-keep').hidden = isLoss;
  for (const period of periods) {
    const show = (row: string, yearly: number) =>
      setText(`out-${row}-${period}`, formatMoney(perPeriod(yearly, period)));
    show('profit', Math.abs(result.profit));
    show('income-tax', result.incomeTax);
    show('ni', result.nationalInsurance);
    show('total', result.total);
    show('keep', result.keep);
  }
  // Match the amount to set aside, which is rounded up so it is always enough.
  setText('out-total-month', formatMoney(result.monthly));

  const share = result.profit > 0 ? (result.total / result.profit) * 100 : 0;
  byId('tape').style.setProperty('--tax-share', `${share}%`);
  byId('tape-block').hidden = result.total === 0;
  // Hide numbers the red part would cut in half.
  document.querySelectorAll<HTMLElement>('.tape__mark').forEach((mark) => {
    mark.style.visibility = Number(mark.textContent) + 7 > 100 - share ? 'hidden' : 'visible';
  });
  setText('tape-text', `Out of every £100 profit, about ${formatMoney(share)} goes to tax.`);

  const note = byId('out-note');
  if (isLoss) {
    note.textContent = `Your expenses are higher than your income, so there is no Income Tax or National Insurance to pay on this work for ${year.label}.`;
  } else if (result.total === 0) {
    note.textContent = `There is no Income Tax or National Insurance to pay on this profit for ${year.label}.`;
  }
  note.hidden = result.total !== 0;

  const firstBill =
    result.possibleFirstBill === null
      ? `Payments on account are not needed when last year's bill was less than ${formatPounds(year.paymentsOnAccountMinimumBill)}, and this estimate is below that.`
      : `On these figures, a first bill could be ${formatMoney(result.possibleFirstBill)} instead of ${formatMoney(result.total)}.`;
  setText('first-bill', firstBill);
  byId('first-bill').hidden = false;

  const pageText = (id: string) => byId(id).textContent ?? '';
  const tableRow = (id: string, label: string) => [
    label,
    ...periods.map((period) => pageText(`out-${id}-${period}`)),
  ];
  const rows = [
    tableRow('profit', isLoss ? 'Loss' : 'Profit'),
    tableRow('income-tax', 'Income Tax'),
    tableRow('ni', 'National Insurance'),
    tableRow('total', 'Total tax'),
  ];
  if (!isLoss) rows.push(tableRow('keep', 'You keep'));
  summary = [
    {
      type: 'summary',
      label: `Set aside each month for ${year.label}`,
      amount: formatMoney(result.monthly),
      note: result.total === 0 ? (note.textContent ?? '') : pageText('tape-text'),
      entered: [
        ['Yearly income', formatMoney(incomeValue)],
        ['Yearly allowable expenses', formatMoney(expensesValue)],
        ['Where you live', scotland.checked ? 'Scotland' : 'England, Wales or Northern Ireland'],
      ],
    },
    { type: 'heading', text: `What you keep in ${year.label}` },
    {
      type: 'table',
      header: ['', 'Year', 'Month', 'Week'],
      rows,
      totalRow: 3,
      highlightRow: isLoss ? undefined : 4,
    },
    result.possibleFirstBill === null
      ? { type: 'note', title: 'Payments on account', text: firstBill }
      : {
          type: 'note',
          title: 'Your first bill can be much higher',
          key: firstBill,
          text: "With your first Self Assessment bill, HMRC usually asks for the full year's tax plus a payment on account: half as much again towards the next year. Another half is due by 31 July.",
          strong: true,
        },
    ...showIncomeRules(incomeValue),
    { type: 'heading', text: 'What this estimate leaves out' },
    {
      type: 'text',
      text: `PAYE wages, student loans, VAT, payments on account and CIS deductions. If contractors take CIS from your pay, use the CIS calculator at ${SITE.url}/cis-calculator/`,
    },
  ];

  return `set aside ${formatMoney(result.monthly)} a month for ${year.label}.`;
}

setUpCalculator({ form: byId<HTMLFormElement>('calculator'), yearLabel: year.label, update });

setUpPdfDownload(
  () =>
    summary && {
      title: `Your ${year.label} tax estimate`,
      fileName: `${SITE.name}-tax-estimate-${year.label.replace('/', '-')}.pdf`.toLowerCase(),
      blocks: summary,
    },
);

// On small screens the table shows one of these at a time.
const table = byId('keep-table');
document.querySelectorAll<HTMLInputElement>('input[name="period"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    table.dataset.period = radio.value;
  });
});
