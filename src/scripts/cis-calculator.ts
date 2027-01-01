import { SITE } from '../config/site';
import { isPastYear, type TaxYear } from '../config/tax-years';
import { formatDate, formatMoney, formatPounds } from '../lib/money';
import type { PdfBlock } from '../lib/pdf';
import { calculateCis, estimateCisDeduction, type CisResult } from '../lib/tax';
import {
  byId,
  readField,
  setText,
  setUpCalculator,
  setUpPdfDownload,
  setUpTaxYears,
  showIncomeRules,
} from './form';

const form = byId<HTMLFormElement>('calculator');
const income = byId<HTMLInputElement>('income');
const expenses = byId<HTMLInputElement>('expenses');
const deducted = byId<HTMLInputElement>('deducted');
const scotland = byId<HTMLInputElement>('scotland');

/** The result on the page, ready to save. null when there isn't one. */
let summary: PdfBlock[] | null = null;

/** What to tell someone who still owes money about payments on account. */
function describeFirstBill({ balance, paymentsOnAccount }: CisResult, year: TaxYear) {
  const firstDate = formatDate(year.paymentDeadline);
  const secondDate = formatDate(year.secondPaymentOnAccountDeadline);
  const minimum = formatPounds(year.paymentsOnAccountMinimumBill);

  if (paymentsOnAccount.status === 'apply') {
    const { firstBill, firstPayment, secondPayment } = paymentsOnAccount;
    return {
      heading: `Your first bill could be ${formatMoney(firstBill)}`,
      figure: `${formatMoney(balance)} you owe + ${formatMoney(firstPayment)} payment on account = ${formatMoney(firstBill)} by ${firstDate}.`,
      detail: `If you didn't make payments on account last year, HMRC usually asks for one with this bill. It goes towards your next year's tax. A second payment of ${formatMoney(secondPayment)} is due by ${secondDate}.`,
    };
  }
  return {
    heading: 'You may not need payments on account',
    figure: `You need to pay the ${formatMoney(balance)} by ${firstDate}.`,
    detail:
      paymentsOnAccount.status === 'mostlyPaidByCis'
        ? `HMRC doesn't usually ask for advance payments towards next year when more than ${year.paymentsOnAccountMaximumPaidPercent}% of your tax was already taken, and CIS covers more than that here.`
        : `HMRC doesn't usually ask for advance payments towards next year when you owe less than ${minimum}.`,
  };
}

function describeRefund(year: TaxYear): string {
  const send = isPastYear(year)
    ? `Send your ${year.label} Self Assessment tax return by ${formatDate(year.paymentDeadline)}`
    : `Send a Self Assessment tax return after the tax year ends on ${formatDate(year.endDate)}`;
  return `${send}, and include your CIS deductions. HMRC works out the final amount and pays back anything you're due.`;
}

const chosenYear = setUpTaxYears(form, (year) => {
  const isPast = isPastYear(year);
  byId('year-not-over').hidden = isPast;
  byId('past-year').hidden = !isPast;
  setText('refund-steps', describeRefund(year));
});

function update(): string | null {
  summary = null;
  const year = chosenYear();
  const incomeValue = readField(income, 'Enter your yearly income, or 0 if you had none');
  const expensesValue = readField(expenses);
  const deductedValue = readField(deducted, 'Enter your CIS deductions, or 0 if you had none');
  if (incomeValue === null || expensesValue === null || deductedValue === null) return null;

  const region = scotland.checked ? 'scotland' : 'restOfUk';
  const result = calculateCis(
    { income: incomeValue, expenses: expensesValue, deducted: deductedValue, region },
    year,
  );
  const amount = formatMoney(Math.abs(result.balance));
  const outcome = result.balance < 0 ? 'refund' : result.balance > 0 ? 'owed' : 'even';
  const label = {
    refund: 'You may get back',
    owed: 'You may still owe',
    even: 'You may have nothing more to pay',
  }[outcome];

  setText('out-balance-label', `${label} for ${year.label}`);
  setText('out-balance', amount);

  setText('out-profit-label', result.profit < 0 ? 'Loss' : 'Profit');
  setText('out-profit', formatMoney(Math.abs(result.profit)));
  setText('out-income-tax', formatMoney(result.incomeTax));
  setText('out-ni', formatMoney(result.nationalInsurance));
  setText('out-total', formatMoney(result.total));
  setText('out-deducted', formatMoney(result.deducted));

  // No contractor can take more than the higher rate, so this is usually a slip.
  const looksTooHigh =
    result.deducted > estimateCisDeduction(incomeValue, year.cis.unregisteredPercent);
  byId('out-check').hidden = !looksTooHigh;

  byId('next-refund').hidden = outcome !== 'refund';
  byId('next-owed').hidden = outcome !== 'owed';
  const firstBill = describeFirstBill(result, year);
  const isHigher = result.paymentsOnAccount.status === 'apply';
  byId('next-owed').classList.toggle('warning--strong', isHigher);
  setText('first-bill-heading', firstBill.heading);
  setText('first-bill-figure', firstBill.figure);
  setText('first-bill-detail', firstBill.detail);

  summary = [
    {
      type: 'summary',
      label: `${label} for ${year.label}`,
      amount,
      note: `The tax on your profit is ${formatMoney(result.total)}, and ${formatMoney(result.deducted)} has already been taken through CIS.`,
      entered: [
        ['Yearly income before CIS', formatMoney(incomeValue)],
        ['Yearly allowable expenses', formatMoney(expensesValue)],
        ['Total CIS deducted', formatMoney(deductedValue)],
        ['Where you live', scotland.checked ? 'Scotland' : 'England, Wales or Northern Ireland'],
      ],
    },
    { type: 'heading', text: `How it adds up for ${year.label}` },
    {
      type: 'table',
      rows: [
        [result.profit < 0 ? 'Loss' : 'Profit', formatMoney(Math.abs(result.profit))],
        ['Income Tax', formatMoney(result.incomeTax)],
        ['National Insurance', formatMoney(result.nationalInsurance)],
        ['Total tax', formatMoney(result.total)],
        ['CIS already taken', formatMoney(result.deducted)],
        [label, amount],
      ],
      totalRow: 3,
      highlightRow: 5,
    },
  ];
  if (looksTooHigh) {
    summary.splice(1, 0, {
      type: 'note',
      title: 'Check your figures',
      text: `These deductions are more than ${year.cis.unregisteredPercent}% of your income, which is the highest CIS rate.`,
      strong: true,
    });
  }
  if (outcome === 'owed') {
    summary.push({
      type: 'note',
      title: firstBill.heading,
      key: firstBill.figure,
      text: firstBill.detail,
      strong: isHigher,
    });
  } else if (outcome === 'refund') {
    summary.push({
      type: 'note',
      title: 'How to get your money back',
      text: `${describeRefund(year)} This PDF is not a claim.`,
    });
  }
  summary.push(
    ...showIncomeRules(incomeValue, year),
    { type: 'heading', text: 'What this estimate leaves out' },
    {
      type: 'text',
      text: isPastYear(year)
        ? `PAYE wages, student loans, VAT, other income, and payments on account already made for ${year.label}.`
        : 'PAYE wages, student loans, VAT and other income.',
    },
  );

  if (outcome === 'even') return `${label}.`;
  const warning = outcome === 'owed' && isHigher ? ` ${firstBill.heading}.` : '';
  return `${label} ${amount} for ${year.label}.${warning}`;
}

setUpCalculator({ form, yearLabel: () => chosenYear().label, update });
setUpPdfDownload(() => {
  const { label } = chosenYear();
  return (
    summary && {
      title: `Your ${label} CIS estimate`,
      fileName: `${SITE.name}-cis-estimate-${label.replace('/', '-')}.pdf`.toLowerCase(),
      yearLabel: label,
      blocks: summary,
    }
  );
});

// "Help me estimate it" fills in the deductions field.
const cisPay = byId<HTMLInputElement>('cis-pay');
byId('use-estimate').addEventListener('click', () => {
  const pay = readField(cisPay, 'Enter your CIS pay');
  if (pay === null) {
    cisPay.focus();
    return;
  }
  const rate = Number(form.querySelector<HTMLInputElement>('input[name="cis-rate"]:checked')!.value);
  const estimate = estimateCisDeduction(pay, rate);
  deducted.value = estimate.toLocaleString('en-GB', {
    minimumFractionDigits: Number.isInteger(estimate) ? 0 : 2,
  });
  setText('estimate-status', `Added ${formatMoney(estimate)} to CIS deductions.`);
  readField(deducted);
  deducted.dispatchEvent(new Event('input', { bubbles: true }));
});

// Enter in the estimate box should fill in the estimate, not submit the form.
cisPay.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  byId('use-estimate').click();
});
