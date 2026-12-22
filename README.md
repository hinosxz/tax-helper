# Tax Helper

Tax Helper is an open-source project aiming at helping French or US citizens file their French and US taxes. This tool is targeted at people holding company equity (RSU, ISO, ESPP).

**DISCLAIMER:** the information shared in this app is based on the personal experience and knowledge of its contributors and most probably contains inaccurate information. Please don't take all of it for granted, verify calculations and / or confirm with a professional tax advisor if you have any doubts or questions. Pull Requests and Issues and more than welcome if you notice anything wrong about the information provided.

## Contribute

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

### Getting Started

First, install the dependencies

```bash
npm i
```

### Running the development server

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the app by modifying any component located in `app/`. The page auto-updates as you edit the files.

### Refreshing historical exchange rates

Run `npm run update-exchange-rates` after each year closes. It downloads [European Central Bank reference rates](https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A) (USD per EUR, daily, 1999 through the previous UTC year), drops explicit nulls, validates coverage and writes date-to-rate maps. Review and commit `public/exchange-rates/` and `lib/ecb-coverage.json` together. To reproduce a download offline, pass the saved SDMX JSON response with `npm run update-exchange-rates -- /path/to/response.json`.

The report downloads only the years it needs. Unbundled years and missing files use `/api/euro/year/[year]`. Missing observations after weekend and French holiday adjustment fail the report rather than silently changing the conversion date. See the [live ECB benchmark](tests/exchange-rates/README.md) for upstream diagnostics.

### Testing

#### Unit tests

```bash
npm test
```

Covers date helpers, number formatting, and the French tax computation rules.

#### E2E tests

E2E tests run the full pipeline — parse an actual E-Trade xlsx file, apply French tax rules, and compare the output against a committed golden file.

```bash
npm run test:e2e
```

See [`tests/e2e/README.md`](tests/e2e/README.md) for how to add new cases or refresh fixture data.
