import { getTaxYear } from '../config/tax-years';
import { formatMoney, formatPounds, MAX_AMOUNT, parseMoney } from '../lib/money';
import { calculateTax } from '../lib/tax';

// Everything here runs in the visitor's browser. Nothing they type is sent,
// saved or added to the page address.

const year = getTaxYear();

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

const form = byId<HTMLFormElement>('calculator');
const income = byId<HTMLInputElement>('income');
const expenses = byId<HTMLInputElement>('expenses');
const scotland = byId<HTMLInputElement>('scotland');
const resultPanel = byId('result');
const empty = byId('result-empty');
const figures = byId('result-figures');
const status = byId('result-status');

const messages = {
  negative: 'Enter 0 or more, without a minus sign',
  invalid: 'Enter an amount in pounds using numbers only, like 45,000 or 45000.50',
  tooLarge: `Enter ${formatPounds(MAX_AMOUNT)} or less`,
};

function setText(id: string, text: string) {
  byId(id).textContent = text;
}

function readField(input: HTMLInputElement, emptyMessage: string | null): number | null {
  const parsed = parseMoney(input.value);
  let error = '';
  let value: number | null = null;

  if (parsed.ok) value = parsed.value;
  else if (parsed.reason !== 'empty') error = messages[parsed.reason];
  else if (emptyMessage) error = emptyMessage;
  else value = 0;

  const errorElement = byId(`${input.id}-error`);
  errorElement.textContent = error;
  errorElement.hidden = error === '';
  if (error) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  return value;
}

/** Updates the page and returns whether there was a result to show. */
function update(): boolean {
  const incomeValue = readField(income, 'Enter your yearly income, or 0 if you had none');
  const expensesValue = readField(expenses, null);
  const valid = incomeValue !== null && expensesValue !== null;

  empty.hidden = valid;
  figures.hidden = !valid;
  if (!valid) {
    setText('result-empty', `Check the amounts you entered to see your ${year.label} estimate.`);
    return false;
  }

  const region = scotland.checked ? 'scotland' : 'restOfUk';
  const result = calculateTax({ income: incomeValue, expenses: expensesValue, region }, year);

  setText('out-monthly', formatMoney(result.monthly));
  setText('out-profit-label', result.profit < 0 ? 'Loss' : 'Profit');
  setText('out-profit', formatMoney(Math.abs(result.profit)));
  setText('out-income-tax', formatMoney(result.incomeTax));
  setText('out-ni', formatMoney(result.nationalInsurance));
  setText('out-total', formatMoney(result.total));

  const share = result.profit > 0 ? (result.total / result.profit) * 100 : 0;
  byId('tape').style.setProperty('--tax-share', `${share}%`);
  byId('tape-block').hidden = result.total === 0;
  // Hide numbers the red part would cut in half.
  document.querySelectorAll<HTMLElement>('.tape__mark').forEach((mark) => {
    mark.style.visibility = Number(mark.textContent) + 7 > 100 - share ? 'hidden' : 'visible';
  });
  setText('tape-text', `Out of every £100 profit, about ${formatMoney(share)} goes to tax.`);

  const note = byId('out-note');
  if (result.profit < 0) {
    note.textContent = `Your expenses are higher than your income, so there is no Income Tax or National Insurance to pay on this work for ${year.label}.`;
  } else if (result.total === 0) {
    note.textContent = `There is no Income Tax or National Insurance to pay on this profit for ${year.label}.`;
  }
  note.hidden = result.total !== 0;

  setText(
    'first-bill',
    result.possibleFirstBill === null
      ? `Payments on account are not needed when last year's bill was less than ${formatPounds(year.paymentsOnAccountMinimumBill)}, and this estimate is below that.`
      : `On these figures, a first bill could be ${formatMoney(result.possibleFirstBill)} instead of ${formatMoney(result.total)}.`,
  );
  byId('first-bill').hidden = false;
  return true;
}

let shown = false;
let announceTimer: number | undefined;

form.addEventListener('submit', (event) => {
  event.preventDefault();
  shown = true;
  window.clearTimeout(announceTimer);
  status.textContent = '';
  if (update()) {
    // Moves keyboard and screen reader users, and small screens, to the answer.
    resultPanel.focus({ preventScroll: true });
    resultPanel.scrollIntoView({ block: 'nearest' });
    if (resultPanel.getBoundingClientRect().bottom > window.innerHeight) {
      resultPanel.scrollIntoView({ block: 'start' });
    }
  } else {
    form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }
});

// After the first result, keep it in step with any changes so an old answer is
// never left next to new figures.
form.addEventListener('input', () => {
  if (!shown) return;
  const valid = update();
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    status.textContent = valid
      ? `Updated: set aside ${byId('out-monthly').textContent} a month for ${year.label}.`
      : '';
  }, 800);
});
