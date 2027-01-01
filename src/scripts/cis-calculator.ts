import { getTaxYear } from '../config/tax-years';
import { formatMoney } from '../lib/money';
import { calculateCis, estimateCisDeduction } from '../lib/tax';
import { byId, readField, setText, setUpCalculator } from './form';

const year = getTaxYear();
const form = byId<HTMLFormElement>('calculator');
const income = byId<HTMLInputElement>('income');
const expenses = byId<HTMLInputElement>('expenses');
const deducted = byId<HTMLInputElement>('deducted');
const scotland = byId<HTMLInputElement>('scotland');

function update(): string | null {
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
  byId('out-check').hidden =
    result.deducted <= estimateCisDeduction(incomeValue, year.cis.unregisteredPercent);

  byId('next-refund').hidden = outcome !== 'refund';
  byId('next-owed').hidden = outcome !== 'owed';
  setText(
    'first-bill',
    result.possibleFirstBillAfterCis === null
      ? "On these figures, you would not usually have to make payments on account."
      : `HMRC usually asks for a payment on account too, so a first bill could be about ${formatMoney(result.possibleFirstBillAfterCis)}.`,
  );

  return outcome === 'even' ? `${label}.` : `${label} ${amount} for ${year.label}.`;
}

setUpCalculator({ form, yearLabel: year.label, update });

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
