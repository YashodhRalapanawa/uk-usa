import { LATE_PENALTIES } from '../config/late-penalties';
import { SITE } from '../config/site';
import { addDays, isDate } from '../lib/dates';
import { calculateLatePenalties, type Charge } from '../lib/late-penalties';
import { formatDate, formatMoney, formatPounds } from '../lib/money';
import type { PdfBlock } from '../lib/pdf';
import { byId, readField, setText, setUpCalculator, setUpPdfDownload, showError } from './form';

const rules = LATE_PENALTIES;
const LAST_DATE = '2031-01-31';

const form = byId<HTMLFormElement>('calculator');
const sentOn = byId<HTMLInputElement>('sent-on');
const taxOnReturn = byId<HTMLInputElement>('tax-on-return');
const unpaid = byId<HTMLInputElement>('unpaid');
const paidOn = byId<HTMLInputElement>('paid-on');

const isLate = (name: 'sent' | 'paid') =>
  form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value === 'no';

/** The result on the page, ready to save. null when there isn't one. */
let summary: PdfBlock[] | null = null;

/** Reads a date after the deadline, and shows or clears its error. */
function readDate(input: HTMLInputElement): string | null {
  const value = input.value;
  let error = '';
  if (!isDate(value)) error = 'Enter a full date, with the day, month and year';
  else if (value <= rules.deadline) {
    error = `Enter a date after ${formatDate(rules.deadline)}, or choose Yes above`;
  } else if (value > LAST_DATE) error = `Enter a date up to ${formatDate(LAST_DATE)}`;
  showError(input, error);
  return error ? null : value;
}

function describeCharge({ kind, from, days }: Charge): string {
  if (kind === 'returnFixed') return 'Late return: first penalty';
  if (kind === 'returnDaily') return `Late return: ${days} ${days === 1 ? 'day' : 'days'} at ${formatPounds(rules.lateReturn.dailyPenalty)} a day`;
  const lastDay = formatDate(addDays(from, -1));
  return kind === 'returnFurther'
    ? `Late return: still not sent after ${lastDay}`
    : `Late payment: still unpaid after ${lastDay}`;
}

function update(): string | null {
  summary = null;
  const lateReturn = isLate('sent');
  const latePayment = isLate('paid');

  // Read every field, so all the errors show at once.
  const sentValue = lateReturn ? readDate(sentOn) : null;
  const taxValue = lateReturn
    ? readField(taxOnReturn, 'Enter the tax on your return, or 0 if there is none')
    : null;
  const unpaidValue = latePayment
    ? readField(unpaid, 'Enter the tax you had not paid, or choose Yes above')
    : null;
  const paidValue = latePayment ? readDate(paidOn) : null;
  if (lateReturn && (sentValue === null || taxValue === null)) return null;
  if (latePayment && (unpaidValue === null || paidValue === null)) return null;
  if (taxValue !== null && unpaidValue !== null && unpaidValue > taxValue) {
    showError(unpaid, "This can't be more than the tax on your return");
    return null;
  }

  const result = calculateLatePenalties(
    sentValue !== null && taxValue !== null ? { sentOn: sentValue, taxOnReturn: taxValue } : null,
    unpaidValue !== null && paidValue !== null ? { paidOn: paidValue, unpaid: unpaidValue } : null,
    rules,
  );
  const toPay = unpaidValue ?? 0;
  const detail =
    result.extra === 0
      ? 'On these answers, there are no penalties or interest.'
      : toPay > 0
        ? `This is on top of the ${formatMoney(toPay)} tax you still had to pay.`
        : 'This is on top of your tax bill.';

  const rows = result.charges.map((charge) => [describeCharge(charge), formatMoney(charge.amount)]);
  if (result.interestDays > 0) {
    const days = `${result.interestDays} ${result.interestDays === 1 ? 'day' : 'days'}`;
    rows.push([`Interest for ${days}`, formatMoney(result.interest)]);
  }
  rows.push(['Penalties and interest', formatMoney(result.extra)]);
  const totalRow = rows.length - 1;
  if (toPay > 0) {
    rows.push(['Unpaid tax', formatMoney(toPay)]);
    rows.push(['Total to pay', formatMoney((Math.round(toPay * 100) + Math.round(result.extra * 100)) / 100)]);
  }

  setText('out-extra', formatMoney(result.extra));
  setText('out-detail', detail);
  byId('out-rows').replaceChildren(
    ...rows.map(([name, amount], index) => {
      const row = document.createElement('div');
      if (index === totalRow || index === rows.length - 1) row.className = 'breakdown__total';
      const term = document.createElement('dt');
      term.textContent = name!;
      const value = document.createElement('dd');
      value.textContent = amount!;
      row.append(term, value);
      return row;
    }),
  );

  const nextReturn =
    result.nextReturnCharge &&
    `If HMRC doesn't have your return by ${formatDate(addDays(result.nextReturnCharge, -1))}, another late return penalty starts the next day.`;
  const nextPayment =
    result.nextPaymentCharge &&
    `If the tax is still unpaid after ${formatDate(addDays(result.nextPaymentCharge, -1))}, HMRC adds another ${rules.latePayment.percent}% of what is left.`;
  for (const [id, text] of [
    ['next-return', nextReturn],
    ['next-payment', nextPayment],
  ] as const) {
    setText(id, text ?? '');
    byId(id).hidden = !text;
  }
  byId('next-steps').hidden = !nextReturn && !nextPayment;

  const entered: [string, string][] = [
    ['Return sent', sentValue ? formatDate(sentValue) : 'On time'],
    ...(taxValue === null ? [] : ([['Tax on the return', formatMoney(taxValue)]] as [string, string][])),
    ...(unpaidValue === null
      ? []
      : ([['Tax not paid on time', formatMoney(unpaidValue)]] as [string, string][])),
    ['Tax paid', paidValue ? formatDate(paidValue) : 'On time'],
  ];
  const nextText = [nextReturn, nextPayment].filter(Boolean).join(' ');
  summary = [
    {
      type: 'summary',
      label: `Penalties and interest for ${rules.label}`,
      amount: formatMoney(result.extra),
      note: detail,
      entered,
    },
    { type: 'heading', text: 'How it adds up' },
    { type: 'table', rows, totalRow, highlightRow: rows.length - 1 },
    ...(nextText
      ? ([
          { type: 'note', title: 'Act soon to keep this down', text: nextText, strong: true },
        ] satisfies PdfBlock[])
      : []),
    {
      type: 'note',
      title: "If you can't pay it all now",
      text: "Send the return anyway, then ask HMRC about a payment plan. If it's agreed before a late payment penalty is due, HMRC doesn't normally charge that penalty while you keep to the plan. Interest still builds up.",
    },
    { type: 'heading', text: 'Who this estimate is for' },
    {
      type: 'text',
      text: `Personal online Self Assessment returns for ${rules.label}, due ${formatDate(rules.deadline)}. It is not for Making Tax Digital volunteers already under the new penalties, paper returns, or people HMRC gave a different deadline. Interest uses ${rules.interestRates.at(-1)!.percent}% a year, which can change. It leaves out payments on account, and interest on the penalties.`,
    },
  ];
  return `Penalties and interest, ${formatMoney(result.extra)}, for ${rules.label}.`;
}

/** Shows only the questions that matter for the answers chosen. */
function showFields() {
  for (const [name, id, inputs] of [
    ['sent', 'return-fields', [sentOn, taxOnReturn]],
    ['paid', 'payment-fields', [unpaid, paidOn]],
  ] as const) {
    const late = isLate(name);
    byId(id).hidden = !late;
    if (!late) inputs.forEach((input) => showError(input, ''));
  }
}

form.querySelectorAll('input[type="radio"]').forEach((radio) => {
  // Runs before the form's own input handler.
  radio.addEventListener('input', showFields);
});
// Browsers can restore the answers when someone comes back to the page.
showFields();

setUpCalculator({ form, yearLabel: () => rules.label, update });
setUpPdfDownload(
  () =>
    summary && {
      title: `Your ${rules.label} late tax costs`,
      fileName: `${SITE.name}-late-penalties-${rules.label.replace('/', '-')}.pdf`.toLowerCase(),
      yearLabel: rules.label,
      blocks: summary,
    },
);
