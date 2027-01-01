# TaxTin

A free "How much should I set aside for tax?" calculator for self-employed
tradespeople in the UK. Built with Astro as a static site. All sums run in the
visitor's browser.

## Run it

Needs Node 22.23.4 or newer.

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # unit tests
npm run check    # type checks
npm run build    # static site in dist/
```

## Before launch

1. Check that `url` in `src/config/site.ts` matches the address Cloudflare
   gives the site.
2. Read the privacy policy and terms, and make sure they are true for you. The
   privacy policy promises to delete emails within 12 months.
3. Check the rates in `src/config/tax-years.ts` and the deadlines in
   `src/config/tax-dates.ts` against GOV.UK.
4. Check the interest rate in `src/config/late-penalties.ts`. It changes when
   the Bank of England changes its base rate.

## Deploy to Cloudflare Pages

Connect the repo with build command `npm run build` and output directory
`dist`. `.node-version` sets the Node version and `public/_headers` sets the
security headers.

Cloudflare Web Analytics is off. If you switch it on in Cloudflare, also set
`analyticsEnabled` to `true` in `src/config/site.ts` so the privacy policy
stays correct.

## Add a new tax year

Follow the steps at the top of `src/config/tax-years.ts`. Links to
`#tax-year-2025-26` on a few pages open the tax calculator with that year
chosen, so update them when you remove a year. Move the deadlines in
`src/config/tax-dates.ts` on each year, after 31 January.

Don't just copy `src/config/late-penalties.ts` for a later return. Some people
follow new penalty rules for 2026/27, and everyone does from 2027/28.

## Fonts

Barlow, under the SIL Open Font License (`src/fonts/LICENSE-Barlow.txt`).
