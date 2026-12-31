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

1. Set the live web address (`url`) in `src/config/site.ts`. It is still
   `https://example.com`, so the sitemap, robots.txt and canonical links are
   wrong until this is done.
2. Read the privacy policy and terms, and make sure they are true for you. The
   privacy policy promises to delete emails within 12 months.
3. Check the rates in `src/config/tax-years.ts` against GOV.UK.

## Deploy to Cloudflare Pages

Connect the repo with build command `npm run build` and output directory
`dist`. `.node-version` sets the Node version and `public/_headers` sets the
security headers.

Cloudflare Web Analytics is off. If you switch it on in Cloudflare, also set
`analyticsEnabled` to `true` in `src/config/site.ts` so the privacy policy
stays correct.

## Add a new tax year

Follow the steps at the top of `src/config/tax-years.ts`.

## Fonts

Barlow, under the SIL Open Font License (`src/fonts/LICENSE-Barlow.txt`).
