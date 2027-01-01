import type { TaxDate } from '../config/tax-dates';

const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
const compact = (iso: string) => iso.replaceAll('-', '');

function dayAfter(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Calendar lines can be at most 75 bytes, so long ones continue on the next. */
function fold(line: string): string {
  const parts = [line.slice(0, 74)];
  for (let i = 74; i < line.length; i += 73) parts.push(` ${line.slice(i, i + 73)}`);
  return parts.join('\r\n');
}

interface CalendarOptions {
  name: string;
  /** Site address without https://, used to give each event a fixed id. */
  host: string;
  dates: TaxDate[];
  /** ISO date the list was last changed. */
  updated: string;
}

/** Makes an iCalendar file of all-day events with reminders 2 weeks and 2 days before. */
export function createCalendar({ name, host, dates, updated }: CalendarOptions): string {
  const reminder = (trigger: string, title: string) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(title)}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
  ];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${name}//Tax dates//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...dates.flatMap(({ date, title, detail, source }) => [
      'BEGIN:VEVENT',
      `UID:${compact(date)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@${host}`,
      `DTSTAMP:${compact(updated)}T000000Z`,
      `DTSTART;VALUE=DATE:${compact(date)}`,
      `DTEND;VALUE=DATE:${compact(dayAfter(date))}`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(`${detail}\nCheck on GOV.UK: ${source}`)}`,
      `URL:${source}`,
      'TRANSP:TRANSPARENT',
      ...reminder('-P14D', title),
      ...reminder('-P2D', title),
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
