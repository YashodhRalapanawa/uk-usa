export const MAX_AMOUNT = 1_000_000_000;

export type ParsedMoney =
  | { ok: true; value: number }
  | { ok: false; reason: 'empty' | 'negative' | 'invalid' | 'tooLarge' };

// 45000, 45000.50, 45,000 or 1,234,567.89. Commas must sit at thousands, so a
// slip such as "45,50" is questioned instead of being read as 4,550.
const PLAIN = /^\d+(\.\d{1,2})?$/;
const WITH_COMMAS = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/;

/** Reads an amount typed by a person. */
export function parseMoney(text: string): ParsedMoney {
  const cleaned = text.replace(/\s/g, '').replace('£', '');
  if (cleaned === '') return { ok: false, reason: 'empty' };

  const negative = /^[-−]/.test(cleaned);
  const digits = cleaned.replace(/^[-−]/, '');
  if (!PLAIN.test(digits) && !WITH_COMMAS.test(digits)) {
    return { ok: false, reason: 'invalid' };
  }

  const value = Number(digits.replaceAll(',', ''));
  if (negative && value !== 0) return { ok: false, reason: 'negative' };
  if (value > MAX_AMOUNT) return { ok: false, reason: 'tooLarge' };
  return { ok: true, value };
}

const withPence = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const wholePounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 0,
});

/** £1,234.50 */
export const formatMoney = (pounds: number) => withPence.format(pounds);
/** £1,235 */
export const formatPounds = (pounds: number) => wholePounds.format(pounds);

/** 31 January 2028, from an ISO date. */
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
