// lib/taxEngine.js
// Forward tax calculation engine.
// All rates and thresholds are read from TAX_RULES — no literal numbers in function bodies.

import { TAX_RULES }   from './taxRules.config.js'
import { INSTRUMENTS } from './instruments.config.js'

// ─── Module-level helpers ────────────────────────────────────────────────────

/** Apply Health & Education Cess to a base tax amount */
const withCess = (tax) => tax * (1 + TAX_RULES.cess)

/** Return the top marginal slab rate (last entry in newRegimeSlabs) */
const topSlabRate = () =>
  TAX_RULES.newRegimeSlabs[TAX_RULES.newRegimeSlabs.length - 1].rate

// ─── Shared result helpers ───────────────────────────────────────────────────

/** Annualised growth rate from principal to finalValue over years */
export function calcCAGR(principal, finalValue, years) {
  if (years <= 0 || principal <= 0 || finalValue <= 0) return 0
  return Math.pow(finalValue / principal, 1 / years) - 1
}

/** Deflate a nominal future value to today's purchasing power */
export function adjustForInflation(value, rate, years) {
  return value / Math.pow(1 + rate, years)
}

/**
 * Build the standard result object returned by every calc function.
 * taxAtSlab and taxAtTop must be pre-computed by the caller.
 */
function buildResult(principal, maturityValue, taxAtSlab, taxAtTop, years, inflationRate) {
  const post    = maturityValue - taxAtSlab
  const postTop = maturityValue - taxAtTop
  const real    = adjustForInflation(post, inflationRate, years)
  return {
    principal,
    maturityValue,
    totalGains:    maturityValue - principal,
    taxAtSlab,
    taxAtTop,
    postTaxAtSlab: post,
    postTaxAtTop:  postTop,
    realPostTax:   real,
    nominalCAGR:   calcCAGR(principal, post, years),
    realCAGR:      calcCAGR(principal, real, years),
  }
}

// ─── Calc functions ──────────────────────────────────────────────────────────

/**
 * Equity Mutual Funds, ELSS, Direct Stocks.
 * Tax at redemption only.
 * Long-term (≥ minHoldingMonths): flat LTCG rate with annual exemption.
 * Short-term: flat STCG rate (not slab-based — both are flat post Budget 2024).
 */
export function calcEquityLike(principal, years, rate, slabRate, inflationRate) {
  if (years <= 0 || principal <= 0)
    return buildResult(principal, principal, 0, 0, years, inflationRate)

  const maturity = principal * Math.pow(1 + rate, years)
  const gain     = maturity - principal
  const { exemptionLimit, rate: ltcgRate, minHoldingMonths } = TAX_RULES.ltcg.equity
  const isLT     = years * 12 > minHoldingMonths

  // LTCG and STCG are both flat rates — taxFn result is the same regardless of slab passed in
  const taxFn = (_sr) =>
    isLT
      ? withCess(Math.max(0, gain - exemptionLimit) * ltcgRate)
      : withCess(gain * TAX_RULES.stcg.equity.rate)

  return buildResult(principal, maturity, taxFn(slabRate), taxFn(topSlabRate()), years, inflationRate)
}

/**
 * Fixed Deposit and Recurring Deposit.
 * Interest taxed every year at slab rate — reduces the compounding base annually.
 * taxAtSlab is 0 in the result because the tax is already baked into maturityValue.
 * taxAtTop represents the extra burden vs pre-tax gross, used for comparison display.
 */
export function calcFD(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  let corpusSlab = principal
  let corpusTop  = principal

  for (let y = 0; y < years; y++) {
    const intS = corpusSlab * rate
    corpusSlab += intS - withCess(intS * slabRate)

    const intT = corpusTop * rate
    corpusTop  += intT - withCess(intT * topSlabRate())
  }

  // preGross = corpus with no tax, used to derive taxAtTop for the comparison chip
  const preGross = principal * Math.pow(1 + rate, years)
  return buildResult(principal, corpusSlab, 0, preGross - corpusTop, years, inflationRate)
}

/**
 * Public Provident Fund — EEE, rate locked by government.
 * Annual contribution capped at TAX_RULES.ppf.annualCap.
 * CAGR computed on total invested (annualAmount × years), not just the first deposit.
 */
export function calcPPF(principal, years, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  const amt  = Math.min(principal, TAX_RULES.ppf.annualCap)
  const rate = TAX_RULES.ppf.rate
  let corpus = 0

  for (let y = 0; y < years; y++) corpus = (corpus + amt) * (1 + rate)

  const real          = adjustForInflation(corpus, inflationRate, years)
  const totalInvested = amt * years

  return {
    principal,
    maturityValue:  corpus,
    totalGains:     corpus - totalInvested,
    taxAtSlab:      0,
    taxAtTop:       0,
    postTaxAtSlab:  corpus,
    postTaxAtTop:   corpus,
    realPostTax:    real,
    nominalCAGR:    calcCAGR(totalInvested, corpus, years),
    realCAGR:       calcCAGR(totalInvested, real, years),
  }
}

/**
 * National Pension System.
 * 60% of corpus is tax-free at retirement (Section 10(12A)).
 * 40% must be used to purchase annuity — taxed as income at slab rate.
 */
export function calcNPS(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  const maturity     = principal * Math.pow(1 + rate, years)
  const { annuityPct } = TAX_RULES.nps

  return buildResult(
    principal,
    maturity,
    withCess(maturity * annuityPct * slabRate),
    withCess(maturity * annuityPct * topSlabRate()),
    years,
    inflationRate,
  )
}

/**
 * Sovereign Gold Bond.
 * Annual interest (TAX_RULES.sgb.interestRate) taxed at slab each year.
 * Gold price appreciates at TAX_RULES.sgb.priceAppreciationRate each year.
 * Capital gain is tax-free at maturity when years >= lockInYears.
 */
export function calcSGB(principal, years, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  const { interestRate, priceAppreciationRate, lockInYears, maturityGainTaxFree } = TAX_RULES.sgb

  // Gold corpus tracks price appreciation only — interest is paid out annually, not compounded
  const goldCorpus = principal * Math.pow(1 + priceAppreciationRate, years)

  // Interest is always on face value (original principal), fixed each year
  const annualInterest = principal * interestRate
  const totalInterest  = annualInterest * years
  const intTaxSlab     = withCess(totalInterest * slabRate)
  const intTaxTop      = withCess(totalInterest * topSlabRate())

  const capGainTax =
    years >= lockInYears && maturityGainTaxFree
      ? 0
      : withCess((goldCorpus - principal) * TAX_RULES.ltcg.gold.rate)

  // maturityValue = gold corpus + gross interest received (interest was real cash, not lost)
  return buildResult(
    principal,
    goldCorpus + totalInterest,
    intTaxSlab + capGainTax,
    intTaxTop  + capGainTax,
    years,
    inflationRate,
  )
}

/**
 * Gold ETF.
 * Long-term (≥ minHoldingMonths): flat LTCG rate.
 * Short-term: taxed at slab rate.
 */
export function calcGold(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  const maturity = principal * Math.pow(1 + rate, years)
  const gain     = maturity - principal
  const { rate: ltcgRate, minHoldingMonths } = TAX_RULES.ltcg.gold
  const isLT     = years * 12 > minHoldingMonths

  return buildResult(
    principal,
    maturity,
    isLT ? withCess(gain * ltcgRate) : withCess(gain * slabRate),
    isLT ? withCess(gain * ltcgRate) : withCess(gain * topSlabRate()),
    years,
    inflationRate,
  )
}

/**
 * Debt Mutual Fund.
 * Section 50AA (April 2023): all gains taxed at slab rate at exit.
 * No LTCG benefit regardless of holding period (TAX_RULES.debtMF.alwaysSlabRate).
 */
export function calcDebtMF(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  const maturity = principal * Math.pow(1 + rate, years)
  const gain     = maturity - principal

  return buildResult(
    principal,
    maturity,
    withCess(gain * slabRate),
    withCess(gain * topSlabRate()),
    years,
    inflationRate,
  )
}

// ─── Engine dispatcher ───────────────────────────────────────────────────────

/**
 * Route a calculation to the correct function for a given instrument key.
 * returnRates overrides default rates from instruments.config.js.
 */
export function runEngine(key, principal, years, slabRate, inflationRate, returnRates) {
  const rate = returnRates[key] ?? INSTRUMENTS[key].defaultRate

  if (['equityMF', 'elss', 'stocks'].includes(key))
    return calcEquityLike(principal, years, rate, slabRate, inflationRate)
  if (['fd', 'rd'].includes(key))
    return calcFD(principal, years, rate, slabRate, inflationRate)
  if (key === 'ppf')    return calcPPF(principal, years, inflationRate)
  if (key === 'nps')    return calcNPS(principal, years, rate, slabRate, inflationRate)
  if (key === 'sgb')    return calcSGB(principal, years, slabRate, inflationRate)
  if (key === 'gold')   return calcGold(principal, years, rate, slabRate, inflationRate)
  if (key === 'debtMF') return calcDebtMF(principal, years, rate, slabRate, inflationRate)

  return null
}
