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

// ─── V2 — Existing holding projection ────────────────────────────────────────

/**
 * Projects an existing holding forward from its current market value.
 * currentValue is treated as the cost basis — tax applies only to future gains.
 *
 * PPF special case: just grow the existing balance at the government rate.
 *   The standard calcPPF() treats input as annual deposit and applies the cap;
 *   that's wrong for an existing lump-sum balance.
 * SGB special case: government rates apply regardless of user's XIRR input.
 * All other instruments: delegate to runEngine with the user's XIRR as the rate.
 */
export function calcFromCurrentValue(instrument, currentValue, xirr, years, slabRate, inflationRate) {
  if (currentValue <= 0) return buildResult(0, 0, 0, 0, years, inflationRate)

  if (instrument === 'ppf') {
    const rate     = TAX_RULES.ppf.rate
    const maturity = currentValue * Math.pow(1 + rate, years)
    const real     = adjustForInflation(maturity, inflationRate, years)
    return {
      principal:     currentValue,
      maturityValue: maturity,
      totalGains:    maturity - currentValue,
      taxAtSlab:     0,
      taxAtTop:      0,
      postTaxAtSlab: maturity,
      postTaxAtTop:  maturity,
      realPostTax:   real,
      nominalCAGR:   calcCAGR(currentValue, maturity, years),
      realCAGR:      calcCAGR(currentValue, real, years),
    }
  }

  if (instrument === 'sgb') return calcSGB(currentValue, years, slabRate, inflationRate)

  return runEngine(instrument, currentValue, years, slabRate, inflationRate, { [instrument]: xirr })
}

/**
 * Projects an additional lump sum invested into an existing holding.
 * The additional amount is the cost basis — same tax logic as calcFromCurrentValue.
 */
export function calcAdditionalLumpsum(instrument, additionalAmount, xirr, years, slabRate, inflationRate) {
  return calcFromCurrentValue(instrument, additionalAmount, xirr, years, slabRate, inflationRate)
}

/** Sentinel returned by calcAdditionalSIP for instruments where SIP is not applicable. */
export const SIP_NOT_AVAILABLE = { sipNotAvailable: true }

/**
 * Projects monthly SIP additions over a full projection horizon.
 *
 * Each instalment k (k = 1 to n) is invested at the start of month k and
 * compounds until exit at projectionYears × 12 months:
 *
 *   grossFV = monthlyAmount × (1+r)^(N−n) × ((1+r)^n − 1) / r
 *
 * where r = (1+xirr)^(1/12) − 1, N = total months to exit, n = effectiveSipMonths.
 *
 * Tax applied at exit on total gains as a lump sum:
 *   – Equity (equityMF/elss/stocks): LTCG 12.5% on gains above ₹1.25L if N > 12 mo, else STCG 20%
 *   – Gold: LTCG 12.5% if N > 24 mo, else slab rate
 *   – PPF: tax-free (EEE); uses PPF government rate, not user's XIRR
 *   – NPS: 40% annuity portion taxed at slab rate
 *   – Debt MF / SGB: slab rate at exit
 *   – FD / RD: SIP not applicable — returns SIP_NOT_AVAILABLE
 *
 * @returns {ResultObject | SIP_NOT_AVAILABLE}
 */
export function calcAdditionalSIP(instrument, monthlyAmount, sipMonths, projectionYears, xirr, slabRate, inflationRate) {
  if (['fd', 'rd'].includes(instrument)) return SIP_NOT_AVAILABLE
  if (monthlyAmount <= 0 || sipMonths <= 0 || projectionYears <= 0)
    return buildResult(0, 0, 0, 0, projectionYears, inflationRate)

  const N = Math.round(projectionYears * 12)
  const n = Math.min(sipMonths, N)
  if (n <= 0) return buildResult(0, 0, 0, 0, projectionYears, inflationRate)

  // PPF uses government rate regardless of user's XIRR input
  const effectiveRate = instrument === 'ppf' ? TAX_RULES.ppf.rate : xirr
  const r = Math.pow(1 + effectiveRate, 1 / 12) - 1

  // Closed-form FV of monthly annuity grown for remaining hold period
  const grossFV = r > 0
    ? monthlyAmount * Math.pow(1 + r, N - n) * (Math.pow(1 + r, n) - 1) / r
    : monthlyAmount * n

  const totalInvested = monthlyAmount * n
  const totalGains    = Math.max(0, grossFV - totalInvested)

  let taxAtSlab = 0
  let taxAtTop  = 0

  if (['equityMF', 'elss', 'stocks'].includes(instrument)) {
    if (N > TAX_RULES.ltcg.equity.minHoldingMonths) {
      const taxable = Math.max(0, totalGains - TAX_RULES.ltcg.equity.exemptionLimit)
      taxAtSlab = withCess(taxable * TAX_RULES.ltcg.equity.rate)
      taxAtTop  = taxAtSlab  // flat rate — bracket-independent
    } else {
      taxAtSlab = withCess(totalGains * TAX_RULES.stcg.equity.rate)
      taxAtTop  = taxAtSlab
    }
  } else if (instrument === 'gold') {
    if (N > TAX_RULES.ltcg.gold.minHoldingMonths) {
      taxAtSlab = withCess(totalGains * TAX_RULES.ltcg.gold.rate)
      taxAtTop  = taxAtSlab
    } else {
      taxAtSlab = withCess(totalGains * slabRate)
      taxAtTop  = withCess(totalGains * topSlabRate())
    }
  } else if (instrument === 'ppf') {
    taxAtSlab = 0
    taxAtTop  = 0
  } else if (instrument === 'nps') {
    taxAtSlab = withCess(grossFV * TAX_RULES.nps.annuityPct * slabRate)
    taxAtTop  = withCess(grossFV * TAX_RULES.nps.annuityPct * topSlabRate())
  } else {
    // debtMF, sgb: slab rate at exit
    taxAtSlab = withCess(totalGains * slabRate)
    taxAtTop  = withCess(totalGains * topSlabRate())
  }

  return buildResult(totalInvested, grossFV, taxAtSlab, taxAtTop, projectionYears, inflationRate)
}
