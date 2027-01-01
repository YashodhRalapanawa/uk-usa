// Sums with ISO dates such as 2027-01-31. Everything is in UTC, so clock
// changes and the visitor's time zone can't move a day.

const DAY = 86_400_000;
const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY;
export const addDays = (date: string, days: number) => toIso(Date.parse(date) + days * DAY);

/** The same day of a later month. Only for days 1 to 28, which every month has. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  if (day > 28) throw new RangeError(`Cannot add months to ${date}`);
  return toIso(Date.UTC(year, month - 1 + months, day));
}

export function isDate(value: string): boolean {
  const time = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(time) && toIso(time) === value;
}
