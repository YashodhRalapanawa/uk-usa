import { formatDate } from '../lib/money';
import { byId, setText } from './form';

// Shows the next deadline and marks the ones that have gone, by UK date.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const daysUntil = (date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

let next: HTMLElement | undefined;
document.querySelectorAll<HTMLElement>('.dates [data-date]').forEach((item) => {
  if (daysUntil(item.dataset.date!) >= 0) {
    next ??= item;
    return;
  }
  item.querySelector('time')!.append(' (this date has passed)');
});

if (next) {
  const date = next.dataset.date!;
  const days = daysUntil(date);
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  setText('next-date-label', 'Your next date');
  setText('next-date-title', next.querySelector('h3')!.textContent!);
  setText('next-date-when', `${formatDate(date)}, ${when}`);
  byId('next-date').hidden = false;
}
