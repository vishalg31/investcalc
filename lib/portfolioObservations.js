// lib/portfolioObservations.js
// Rule-based observation engine for portfolio mode.
// All thresholds come from constants defined below or from TAX_RULES/INSTRUMENTS config.
// No magic numbers inside rule function bodies.

import { TAX_RULES }                       from './taxRules.config.js'
import { INSTRUMENTS, INSTRUMENT_ORDER }   from './instruments.config.js'
import { fmtShort, fmtPct, calcCAGR, adjustForInflation } from './formatters.js'

// ─── Threshold constants ─────────────────────────────────────────────────────

/** Minimum horizon (years) to trigger the "no equity" opportunity rule */
const EQUITY_HORIZON_MIN       = 7

/** An instrument generating > this share of total tax triggers the drag warning */
const TAX_DRAG_THRESHOLD       = 0.5

/** ...but only if it represents < this share of total allocation */
const TAX_DRAG_ALLOC_MAX       = 0.6

/** Equity generating > this share of total gains triggers Rule 3 */
const EQUITY_GAINS_THRESHOLD   = 0.6

/** ...but only if equity allocation is < this share of portfolio (Rule 3) */
const EQUITY_ALLOC_MAX         = 0.5

/** Single instrument > this share of portfolio triggers the concentration insight */
const CONCENTRATION_THRESHOLD  = 0.70

/** Blended real CAGR must exceed this for the "well-structured" positive signal */
const BLENDED_CAGR_THRESHOLD   = 0.05

/** Maximum number of observations shown to the user */
const OBS_CAP                  = 5

// ─── Instrument groups ───────────────────────────────────────────────────────

const EQUITY_KEYS   = ['equityMF', 'elss', 'stocks']
const LOCK_IN_KEYS  = ['elss', 'ppf', 'sgb', 'nps']

// ─── Internal helpers ────────────────────────────────────────────────────────

function getActiveKeys(allocations) {
  return INSTRUMENT_ORDER.filter(k => (allocations[k] || 0) > 0)
}

/**
 * Build a flat stats array for all active instruments.
 * Shared by several rules to avoid repeating the same derivation.
 */
function buildStats(allocations, results, totalInvested) {
  return getActiveKeys(allocations).map(k => {
    const r   = results[k]
    const amt = allocations[k] || 0
    return {
      key:     k,
      cfg:     INSTRUMENTS[k],
      result:  r,
      amt,
      pct:     amt / totalInvested,
      tax:     r?.taxAtSlab    || 0,
      postTax: r?.postTaxAtSlab || 0,
      gains:   r?.totalGains   || 0,
    }
  })
}

// ─── Rule functions ──────────────────────────────────────────────────────────

/**
 * Rule 1 — Tax drag
 * Fires when one instrument generates > TAX_DRAG_THRESHOLD of total tax
 * but represents < TAX_DRAG_ALLOC_MAX of total allocation.
 */
export function taxDragRule({ allocations, results, totalInvested }) {
  const stats    = buildStats(allocations, results, totalInvested)
  const totalTax = stats.reduce((s, x) => s + x.tax, 0)
  if (totalTax <= 0) return null

  const worst    = [...stats].sort((a, b) => b.tax - a.tax)[0]
  const taxShare = worst.tax / totalTax

  if (taxShare > TAX_DRAG_THRESHOLD && worst.pct < TAX_DRAG_ALLOC_MAX) {
    return {
      type:  'warning',
      icon:  '⚠️',
      title: `Heavy tax drag from ${worst.cfg.label}`,
      body:  `${worst.cfg.label} is ${Math.round(worst.pct * 100)}% of your investment but generating ${Math.round(taxShare * 100)}% of your total tax bill (₹${fmtShort(worst.tax)}). This is because it uses slab-rate taxation with no special treatment.`,
    }
  }
  return null
}

/**
 * Rule 2 — Long horizon, no equity
 * Fires when years >= EQUITY_HORIZON_MIN and no equity is allocated.
 */
export function noEquityRule({ allocations, years }) {
  const equityTotal = EQUITY_KEYS.reduce((s, k) => s + (allocations[k] || 0), 0)
  if (years >= EQUITY_HORIZON_MIN && equityTotal === 0) {
    return {
      type:  'opportunity',
      icon:  '💡',
      title: 'Long horizon, no equity',
      body:  `With ${years} years, you qualify for the ${TAX_RULES.ltcg.equity.rate * 100}% LTCG tax rate on equity — one of the most favourable in any instrument. Currently ₹0 allocated to equity. Even a 20–30% allocation could meaningfully improve post-tax returns.`,
    }
  }
  return null
}

/**
 * Rule 3 — Equity doing the heavy lifting
 * Fires when equity generates > EQUITY_GAINS_THRESHOLD of total gains
 * but is < EQUITY_ALLOC_MAX of total allocation.
 */
export function equityConcentrationRule({ allocations, results, totalInvested }) {
  const equityTotal = EQUITY_KEYS.reduce((s, k) => s + (allocations[k] || 0), 0)
  if (equityTotal === 0) return null

  const stats      = buildStats(allocations, results, totalInvested)
  const totalGains = stats.reduce((s, x) => s + x.gains, 0)
  if (totalGains <= 0) return null

  const equityGains = EQUITY_KEYS.reduce((s, k) => s + (results[k]?.totalGains || 0), 0)
  const equityShare = equityGains / totalGains
  const equityAlloc = equityTotal / totalInvested

  if (equityShare > EQUITY_GAINS_THRESHOLD && equityAlloc < EQUITY_ALLOC_MAX) {
    return {
      type:  'insight',
      icon:  '📈',
      title: 'Equity doing the heavy lifting',
      body:  `${Math.round(equityAlloc * 100)}% of your money is in equity, but it's generating ${Math.round(equityShare * 100)}% of your total gains. Your other allocations are growing more slowly and paying slab-rate tax.`,
    }
  }
  return null
}

/**
 * Rule 4 — FD and Debt MF both present
 * Both are slab-rate instruments; FD hurts compounding by taxing annually.
 */
export function fdDebtMFRedundancyRule({ allocations }) {
  if ((allocations.fd || 0) > 0 && (allocations.debtMF || 0) > 0) {
    return {
      type:  'insight',
      icon:  '🔁',
      title: 'FD and Debt MF — similar tax, one is better',
      body:  "Both Fixed Deposit and Debt Mutual Fund are taxed at your slab rate. But FD taxes interest every year (hurting compounding), while Debt MF defers tax to exit. If you're holding both for the same goal, Debt MF is usually more efficient.",
    }
  }
  return null
}

/**
 * Rule 5 — PPF under-utilised
 * Fires when PPF is allocated but below annualCap with sufficient horizon.
 */
export function ppfUnderutilisedRule({ allocations, years }) {
  const ppfAmt = allocations.ppf || 0
  if (ppfAmt > 0 && ppfAmt < TAX_RULES.ppf.annualCap && years >= TAX_RULES.ppf.lockInYears) {
    const gap = TAX_RULES.ppf.annualCap - ppfAmt
    return {
      type:  'opportunity',
      icon:  '💡',
      title: 'PPF has room for more',
      body:  `You've allocated ₹${fmtShort(ppfAmt)} to PPF but the annual cap is ₹${fmtShort(TAX_RULES.ppf.annualCap)}. You could invest ₹${fmtShort(gap)} more each year — completely tax-free. With your ${years}-year horizon this would make a significant difference.`,
    }
  }
  return null
}

/**
 * Rule 6 — Lock-in mismatch
 * Fires for each locked instrument whose lock-in exceeds the horizon.
 * Returns an array (may fire for multiple instruments).
 */
export function lockInMismatchRule({ allocations, years }) {
  const obs = []
  LOCK_IN_KEYS.forEach(k => {
    const amt    = allocations[k] || 0
    const lockIn = INSTRUMENTS[k].lockInYears
    if (amt > 0 && lockIn !== 999 && lockIn > years) {
      obs.push({
        type:  'warning',
        icon:  '🔒',
        title: `${INSTRUMENTS[k].label} locked beyond your horizon`,
        body:  `You've allocated ₹${fmtShort(amt)} to ${INSTRUMENTS[k].label}, which has a ${lockIn}-year lock-in. Your horizon is only ${years} years — you won't be able to access this money when you need it.`,
      })
    }
  })
  return obs.length > 0 ? obs : null
}

/**
 * Rule 7 — Negative real return
 * Fires for each active instrument where realCAGR < 0.
 * Returns an array (may fire for multiple instruments).
 */
export function negativeRealReturnRule({ allocations, results, totalInvested, inflationRate }) {
  const stats = buildStats(allocations, results, totalInvested)
  const obs   = []
  stats.forEach(({ cfg, result }) => {
    if (result && result.realCAGR < 0) {
      obs.push({
        type:  'warning',
        icon:  '📉',
        title: `${cfg.label} losing value in real terms`,
        body:  `After tax and ${(inflationRate * 100).toFixed(0)}% inflation, your ${cfg.label} investment has a negative real return of ${fmtPct(result.realCAGR)}. You're losing purchasing power. Consider whether this allocation makes sense.`,
      })
    }
  })
  return obs.length > 0 ? obs : null
}

/**
 * Rule 8 — High concentration
 * Fires for any instrument taking > CONCENTRATION_THRESHOLD of the portfolio
 * when more than one instrument is active.
 * Returns an array (may fire for multiple instruments, though rarely).
 */
export function highConcentrationRule({ allocations, results, totalInvested }) {
  const stats      = buildStats(allocations, results, totalInvested)
  const activeKeys = getActiveKeys(allocations)
  const obs        = []
  stats.forEach(({ cfg, pct }) => {
    if (pct > CONCENTRATION_THRESHOLD && activeKeys.length > 1) {
      obs.push({
        type:  'insight',
        icon:  '⚖️',
        title: `${Math.round(pct * 100)}% concentration in ${cfg.label}`,
        body:  `More than ${Math.round(CONCENTRATION_THRESHOLD * 100)}% of your portfolio is in a single instrument. This concentrates both return and risk. Consider whether this level of allocation matches your risk appetite.`,
      })
    }
  })
  return obs.length > 0 ? obs : null
}

/**
 * Rule 9 — Well-structured portfolio (positive signal)
 * Only called when no other rules have fired.
 * Fires when blended real CAGR exceeds BLENDED_CAGR_THRESHOLD.
 */
export function wellStructuredRule({ allocations, results, totalInvested, years, inflationRate }) {
  const totalPostTax = INSTRUMENT_ORDER
    .filter(k => (allocations[k] || 0) > 0)
    .reduce((s, k) => s + (results[k]?.postTaxAtSlab || 0), 0)

  const blendedRealCAGR = calcCAGR(
    totalInvested,
    adjustForInflation(totalPostTax, inflationRate, years),
    years,
  )

  if (blendedRealCAGR > BLENDED_CAGR_THRESHOLD) {
    return {
      type:  'positive',
      icon:  '✅',
      title: 'Well-structured portfolio',
      body:  `Your portfolio has a blended real CAGR of ${fmtPct(blendedRealCAGR)} — comfortably above inflation. Tax exposure is spread across instruments, and you have a mix of growth and stability.`,
    }
  }
  return null
}

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Run all 9 observation rules against a portfolio snapshot.
 * Rules 1–8 fire independently; Rule 9 fires only when nothing else fired.
 * Returns at most OBS_CAP observations.
 *
 * @param {object} portfolioData
 * @param {object} portfolioData.allocations   { [instrumentKey]: number }
 * @param {object} portfolioData.results       { [instrumentKey]: engineResultObject }
 * @param {number} portfolioData.totalInvested sum of all allocations
 * @param {number} portfolioData.years         investment horizon
 * @param {number} portfolioData.slabRate      user's income tax slab rate
 * @param {number} portfolioData.inflationRate expected annual inflation
 * @returns {Array<{type, icon, title, body}>}
 */
export function generateObservations(portfolioData) {
  const { allocations, totalInvested } = portfolioData
  if (getActiveKeys(allocations).length === 0 || totalInvested === 0) return []

  const regularRules = [
    taxDragRule,
    noEquityRule,
    equityConcentrationRule,
    fdDebtMFRedundancyRule,
    ppfUnderutilisedRule,
    lockInMismatchRule,
    negativeRealReturnRule,
    highConcentrationRule,
  ]

  // Rules 6, 7, 8 can return arrays; flatten all results uniformly
  const observations = regularRules.flatMap(rule => {
    const res = rule(portfolioData)
    if (!res) return []
    return Array.isArray(res) ? res : [res]
  })

  // Rule 9: positive signal — only when no warnings/insights fired
  if (observations.length === 0) {
    const positive = wellStructuredRule(portfolioData)
    if (positive) observations.push(positive)
  }

  return observations.slice(0, OBS_CAP)
}
