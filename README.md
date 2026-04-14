# InvestCore

**Where should your money grow?**

Compare every major Indian investment instrument side-by-side — post-tax, inflation-adjusted — or build your own portfolio and see combined returns.

## Features

- **Compare mode** — ranks all instruments by real CAGR, nominal CAGR, total gains, or real value
- **Portfolio builder** — allocate across instruments and see blended post-tax returns
- **Tax-accurate** — FY 2025-26 New Tax Regime rules, LTCG/STCG, Section 50AA, NPS rules
- **Inflation-adjusted** — real returns calculated at a configurable inflation rate
- **Step-by-step breakdown** — see exactly how each post-tax number is calculated
- **Year-by-year table** — expandable corpus growth for every instrument

## Instruments covered

Equity MF · ELSS · Direct Stocks · PPF · NPS · Sovereign Gold Bond · Gold ETF · Fixed Deposit · Recurring Deposit · Debt Mutual Fund

## Tech stack

- [Next.js 15](https://nextjs.org/) (App Router)
- [DM Serif Display](https://fonts.google.com/specimen/DM+Serif+Display) + [Geist](https://fonts.google.com/specimen/Geist) — Google Fonts
- No external dependencies beyond Next.js and React

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Tax rules

All tax rules are centralised in `lib/taxRules.config.js`. To update for a new budget, edit that file only — no changes needed elsewhere.

## Disclaimer

For financial planning purposes only. Returns are not guaranteed. Not financial advice — consult a SEBI-registered advisor. FY 2025-26 rules. Surcharge excluded.
