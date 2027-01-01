import type { APIRoute } from 'astro';
import { SITE } from '../config/site';
import { DATES_CHECKED, QUARTERLY_DATES, TAX_DATES } from '../config/tax-dates';
import { createCalendar } from '../lib/calendar';

const calendars = { 'tax-dates': TAX_DATES, 'quarterly-updates': QUARTERLY_DATES };

export const getStaticPaths = () =>
  Object.entries(calendars).map(([calendar, dates]) => ({ params: { calendar }, props: { dates } }));

export const GET: APIRoute = ({ props }) =>
  new Response(
    createCalendar({
      name: SITE.name,
      host: new URL(SITE.url).host,
      dates: props.dates,
      updated: DATES_CHECKED,
    }),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } },
  );
