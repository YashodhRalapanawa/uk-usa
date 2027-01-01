import { SITE } from '../config/site';
import { getTaxYear } from '../config/tax-years';
import { formatPounds, MAX_AMOUNT, parseMoney } from '../lib/money';
import { createPdf, type PdfBlock } from '../lib/pdf';

// Shared by the calculators. Everything runs in the visitor's browser. Nothing
// they type is sent, saved or added to the page address.

export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

export function setText(id: string, text: string) {
  byId(id).textContent = text;
}

const messages = {
  negative: 'Enter 0 or more, without a minus sign',
  invalid: 'Enter an amount in pounds using numbers only, like 45,000 or 45000.50',
  tooLarge: (max: number) => `Enter ${formatPounds(max)} or less`,
};

/**
 * Reads a money field and shows or clears its error. A blank field counts as 0
 * unless there is an emptyMessage.
 */
export function readField(
  input: HTMLInputElement,
  emptyMessage?: string,
  max = MAX_AMOUNT,
): number | null {
  const parsed = parseMoney(input.value);
  let error = '';
  let value: number | null = null;

  if (parsed.ok && parsed.value <= max) value = parsed.value;
  else if (parsed.ok || parsed.reason === 'tooLarge') error = messages.tooLarge(max);
  else if (parsed.reason !== 'empty') error = messages[parsed.reason];
  else if (emptyMessage) error = emptyMessage;
  else value = 0;

  showError(input, error);
  return value;
}

/** Reads a plain number, such as days or weeks, that must be within a range. */
export function readNumber(
  input: HTMLInputElement,
  { min, max, message }: { min: number; max: number; message: string },
): number | null {
  const text = input.value.trim();
  const value = /^\d{1,3}(\.\d)?$/.test(text) ? Number(text) : NaN;
  const valid = value >= min && value <= max;
  showError(input, valid ? '' : message);
  return valid ? value : null;
}

/** Shows an error above a field, or clears it if the message is blank. */
export function showError(input: HTMLInputElement, error: string) {
  const errorElement = byId(`${input.id}-error`);
  errorElement.textContent = error;
  errorElement.hidden = error === '';
  if (error) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/**
 * Shows the VAT and Making Tax Digital notes that apply at this yearly income,
 * and returns them for the PDF.
 */
export function showIncomeRules(income: number): PdfBlock[] {
  const year = getTaxYear();
  const rules = [
    { id: 'rule-vat', applies: income > year.vatRegistrationThreshold },
    { id: 'rule-mtd', applies: income > year.makingTaxDigital.incomeThreshold },
  ];
  const shown: PdfBlock[] = [];
  for (const { id, applies } of rules) {
    const element = byId(id);
    element.hidden = !applies;
    if (!applies) continue;
    const words = (selector: string) =>
      (element.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    shown.push({ type: 'note', title: words('h3'), text: words('p') });
  }
  return shown;
}

interface CalculatorOptions {
  form: HTMLFormElement;
  /** Shown in messages, e.g. 2026/27. */
  yearLabel: string;
  /** Fills in the result and returns a summary to read out, or null if invalid. */
  update: () => string | null;
}

/** Connects a form to the #result panel. */
export function setUpCalculator({ form, yearLabel, update }: CalculatorOptions) {
  const panel = byId('result');
  const status = byId('result-status');
  let shown = false;
  let announceTimer: number | undefined;

  const refresh = () => {
    const summary = update();
    byId('result-empty').hidden = summary !== null;
    byId('result-figures').hidden = summary === null;
    if (summary === null) {
      setText('result-empty', `Check your answers to see your ${yearLabel} estimate.`);
    }
    return summary;
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    shown = true;
    window.clearTimeout(announceTimer);
    status.textContent = '';
    if (refresh() === null) {
      form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    // Moves keyboard and screen reader users, and small screens, to the answer.
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
    if (panel.getBoundingClientRect().bottom > window.innerHeight) {
      panel.scrollIntoView({ block: 'start' });
    }
  });

  // After the first result, keep it in step with any changes so an old answer
  // is never left next to new figures.
  form.addEventListener('input', () => {
    if (!shown) return;
    const summary = refresh();
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      status.textContent = summary === null ? '' : `Updated: ${summary}`;
    }, 800);
  });
}

interface PdfSummary {
  title: string;
  fileName: string;
  /** The tax year, if it isn't the one the site uses. */
  yearLabel?: string;
  blocks: PdfBlock[];
}

/** Makes the "Download PDF" button save the result currently on the page. */
export function setUpPdfDownload(getSummary: () => PdfSummary | null) {
  byId('download-pdf').addEventListener('click', () => {
    const summary = getSummary();
    if (!summary) return;
    const today = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date());
    const pdf = createPdf({
      brand: SITE.name,
      title: summary.title,
      details: [`Tax year ${summary.yearLabel ?? getTaxYear().label}`, `Made on ${today}`],
      blocks: summary.blocks,
      footer: `${SITE.name} gives estimates only, not tax advice. It is independent and is not connected to HMRC or GOV.UK. Check your figures before you rely on them.`,
      link: SITE.url,
    });
    const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = summary.fileName;
    link.click();
    // Give slower phones time to start saving the file.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
}
