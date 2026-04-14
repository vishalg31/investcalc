'use client'

import { useState, useEffect }  from 'react'
import { INSTRUMENTS }          from '../../lib/instruments.config.js'
import { TAX_RULES }            from '../../lib/taxRules.config.js'
import { fmtShort, fmtPct }    from '../../lib/formatters.js'
import YearlyTable              from './YearlyTable.jsx'

const TOP_SLAB_PCT = Math.round(
  TAX_RULES.newRegimeSlabs[TAX_RULES.newRegimeSlabs.length - 1].rate * 100,
)

const NOMINAL_CAGR_GOOD = 0.08
const NOMINAL_CAGR_WARN = 0.05
const REAL_CAGR_GOOD    = 0.03

const STAT_DEFS = {
  nominalCAGR: 'Annual growth rate before adjusting for inflation — the headline number you see on fund fact sheets and advertisements.',
  realCAGR:    'What your money actually earns in today\'s buying power. Nominal return minus inflation. A positive real CAGR means your wealth is genuinely growing; negative means inflation is winning.',
  totalGains:  'Your total profit — final corpus minus the amount you originally invested, after all taxes are paid.',
  realPostTax: 'Your post-tax corpus converted back to today\'s rupees. Inflation erodes value over time; this shows what you\'ll actually be able to buy when you withdraw.',
}

// ── Bracket note label per instrument ────────────────────────────────────────

function getMainLabel(key, slabRate, years) {
  const pct = Math.round(slabRate * 100)
  const isEquity = ['equityMF', 'elss', 'stocks'].includes(key)
  if (isEquity) {
    const isLT = years * 12 > TAX_RULES.ltcg.equity.minHoldingMonths
    return isLT
      ? 'Post-tax value · LTCG 12.5% (bracket-independent)'
      : 'Post-tax value · STCG 20% (bracket-independent)'
  }
  if (key === 'ppf')    return 'Post-tax value · fully tax-free (EEE)'
  if (key === 'nps')    return `Post-tax value · 40% annuity at your ${pct}%`
  if (key === 'sgb')    return `Post-tax value · interest at your ${pct}%`
  if (key === 'gold') {
    const isLT = years * 12 > TAX_RULES.ltcg.gold.minHoldingMonths
    return isLT
      ? 'Post-tax value · LTCG 12.5% (bracket-independent)'
      : `Post-tax value · STCG at your ${pct}%`
  }
  return `Post-tax value · your ${pct}% bracket`
}

// ── Step-by-step breakdown builder ───────────────────────────────────────────

function buildBreakdown(key, principal, years, rate, slabRate, result) {
  const { cess, ltcg, stcg, ppf: ppfRules, nps: npsRules, sgb: sgbRules } = TAX_RULES
  const pct = Math.round(slabRate * 100)

  if (['equityMF', 'elss', 'stocks'].includes(key)) {
    const maturity   = principal * Math.pow(1 + rate, years)
    const gain       = maturity - principal
    const isLT       = years * 12 > ltcg.equity.minHoldingMonths
    const steps = [
      { label: 'Principal',                              value: fmtShort(principal) },
      { label: `Growth at ${(rate*100).toFixed(1)}% for ${years} yr${years>1?'s':''}`, value: fmtShort(maturity) },
      { label: 'Total gains',                            value: fmtShort(gain) },
    ]
    if (isLT) {
      const taxableGain = Math.max(0, gain - ltcg.equity.exemptionLimit)
      const baseTax     = taxableGain * ltcg.equity.rate
      const cessAmt     = baseTax * cess
      steps.push(
        { label: 'LTCG exemption (Section 112A)',        value: `−${fmtShort(ltcg.equity.exemptionLimit)}`, note: 'First ₹1.25L of gains tax-free every year' },
        { label: 'Taxable gains',                        value: fmtShort(taxableGain) },
        { label: 'LTCG tax at 12.5%',                   value: fmtShort(baseTax),     note: 'Flat rate — your bracket has no effect' },
        { label: 'Health & Education cess at 4%',        value: fmtShort(cessAmt) },
        { label: 'Total tax',                            value: fmtShort(baseTax + cessAmt), highlight: true },
      )
    } else {
      const baseTax = gain * stcg.equity.rate
      const cessAmt = baseTax * cess
      steps.push(
        { label: 'STCG tax at 20% (Section 111A)',       value: fmtShort(baseTax),     note: 'Held < 1 year — flat rate, bracket has no effect' },
        { label: 'Health & Education cess at 4%',        value: fmtShort(cessAmt) },
        { label: 'Total tax',                            value: fmtShort(baseTax + cessAmt), highlight: true },
      )
    }
    steps.push({ label: 'Post-tax value', value: fmtShort(result.postTaxAtSlab), final: true })
    return {
      steps,
      bracketNote: `Your ${pct}% income bracket has no effect — equity is taxed at flat rates`,
    }
  }

  if (['fd', 'rd'].includes(key)) {
    const preGross = principal * Math.pow(1 + rate, years)
    return {
      steps: [
        { label: 'Principal',                                    value: fmtShort(principal) },
        { label: `Pre-tax maturity at ${(rate*100).toFixed(1)}%`, value: fmtShort(preGross) },
        { label: `Interest taxed annually at ${pct}% + 4% cess`, value: '',          note: 'Tax reduces compounding base each year — see year-by-year table' },
        { label: 'Post-tax value',                               value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to every rupee of interest earned`,
    }
  }

  if (key === 'ppf') {
    const annualAmt = Math.min(principal, ppfRules.annualCap)
    return {
      steps: [
        { label: 'Annual deposit',                      value: fmtShort(annualAmt),   note: principal > ppfRules.annualCap ? `Capped at ₹1.5L/yr limit` : undefined },
        { label: `Government rate ${(ppfRules.rate*100).toFixed(1)}% compounded`, value: '' },
        { label: 'Tax on contributions',                value: 'Exempt (Section 80C under old regime)' },
        { label: 'Tax on interest',                     value: 'Exempt' },
        { label: 'Tax on withdrawal',                   value: 'Exempt' },
        { label: 'Post-tax value',                      value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: 'Bracket irrelevant — PPF is EEE: exempt at every stage',
    }
  }

  if (key === 'nps') {
    const maturity    = result.maturityValue
    const taxFreePart = maturity * (1 - npsRules.annuityPct)
    const annuityPart = maturity * npsRules.annuityPct
    const baseTax     = annuityPart * slabRate
    const cessAmt     = baseTax * cess
    return {
      steps: [
        { label: 'Maturity corpus',                     value: fmtShort(maturity) },
        { label: '60% lump sum — tax-free',             value: fmtShort(taxFreePart), note: 'Section 10(12A)' },
        { label: '40% must buy annuity',                value: fmtShort(annuityPart), note: 'Annuity income taxed as salary' },
        { label: `Tax at your ${pct}% bracket`,         value: fmtShort(baseTax) },
        { label: 'Health & Education cess at 4%',       value: fmtShort(cessAmt) },
        { label: 'Total tax',                           value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',                      value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies only to the 40% annuity portion`,
    }
  }

  if (key === 'sgb') {
    const annualInterest  = principal * sgbRules.interestRate
    const totalInterest   = annualInterest * years
    const intBaseTax      = totalInterest * slabRate
    const intCess         = intBaseTax * cess
    const goldCorpus      = principal * Math.pow(1 + sgbRules.priceAppreciationRate, years)
    const capGainTaxFree  = years >= sgbRules.lockInYears
    const capGainTax      = capGainTaxFree ? 0 : (goldCorpus - principal) * ltcg.gold.rate * (1 + cess)
    return {
      steps: [
        { label: 'Principal',                                       value: fmtShort(principal) },
        { label: `Gold corpus at 7% appreciation × ${years} yrs`,  value: fmtShort(goldCorpus) },
        { label: `2.5% interest on face value × ${years} yrs`,     value: fmtShort(totalInterest), note: 'Paid annually — not compounded into corpus' },
        { label: `Interest tax at ${pct}% + 4% cess`,              value: `−${fmtShort(intBaseTax + intCess)}` },
        { label: 'Capital gain tax',                                value: capGainTaxFree ? 'Nil — held ≥ 8 years' : `−${fmtShort(capGainTax)}`, note: capGainTaxFree ? 'Tax-free at maturity for original subscribers' : 'LTCG 12.5% + cess' },
        { label: 'Post-tax value',                                  value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to the 2.5% annual interest only`,
    }
  }

  if (key === 'gold') {
    const maturity = principal * Math.pow(1 + rate, years)
    const gain     = maturity - principal
    const isLT    = years * 12 > ltcg.gold.minHoldingMonths
    const baseTax  = isLT ? gain * ltcg.gold.rate : gain * slabRate
    const cessAmt  = baseTax * cess
    return {
      steps: [
        { label: 'Principal',                                      value: fmtShort(principal) },
        { label: `Growth at ${(rate*100).toFixed(1)}% × ${years} yr${years>1?'s':''}`, value: fmtShort(maturity) },
        { label: 'Total gains',                                    value: fmtShort(gain) },
        { label: isLT ? 'LTCG tax at 12.5%' : `STCG at your ${pct}%`, value: fmtShort(baseTax), note: isLT ? 'Held ≥ 2 years — flat rate' : 'Held < 2 years — bracket applies' },
        { label: 'Health & Education cess at 4%',                  value: fmtShort(cessAmt) },
        { label: 'Total tax',                                      value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',                                 value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: isLT
        ? 'LTCG 12.5% flat — bracket has no effect (held ≥ 2 years)'
        : `Your ${pct}% bracket applies — held under 2 years`,
    }
  }

  if (key === 'debtMF') {
    const maturity = principal * Math.pow(1 + rate, years)
    const gain     = maturity - principal
    const baseTax  = gain * slabRate
    const cessAmt  = baseTax * cess
    return {
      steps: [
        { label: 'Principal',                                      value: fmtShort(principal) },
        { label: `Growth at ${(rate*100).toFixed(1)}% × ${years} yr${years>1?'s':''}`, value: fmtShort(maturity) },
        { label: 'Total gains',                                    value: fmtShort(gain) },
        { label: `Tax at your ${pct}% bracket`,                    value: fmtShort(baseTax), note: 'Section 50AA — no LTCG benefit regardless of holding' },
        { label: 'Health & Education cess at 4%',                  value: fmtShort(cessAmt) },
        { label: 'Total tax',                                      value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',                                 value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to all gains — Section 50AA removed LTCG benefit`,
    }
  }

  return { steps: [], bracketNote: '' }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function InstrumentCard({
  instrumentKey,
  result,
  rank,
  isLocked,
  lockInLabel,
  principal,
  years,
  slabRate,
  returnRates,
}) {
  const [expanded,      setExpanded]      = useState(false)
  const [showCalc,      setShowCalc]      = useState(false)
  const [activeTooltip, setActiveTooltip] = useState(null)

  useEffect(() => {
    if (!activeTooltip) return
    const close = () => setActiveTooltip(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [activeTooltip])

  const cfg       = INSTRUMENTS[instrumentKey]
  const rate      = returnRates[instrumentKey] ?? cfg.defaultRate
  const isTopPick = rank <= 3 && !isLocked
  const nom       = result?.nominalCAGR
  const real      = result?.realCAGR

  const toggleTooltip = (key, e) => {
    e.stopPropagation()
    setActiveTooltip(prev => prev === key ? null : key)
  }

  const StatLabel = ({ statKey, children }) => (
    <div className="stat-label-row">
      <span>{children}</span>
      <button
        className={`info-btn ${activeTooltip === statKey ? 'active' : ''}`}
        onClick={e => toggleTooltip(statKey, e)}
        aria-label={`What is ${children}?`}
      >i</button>
      {activeTooltip === statKey && (
        <div className="info-tooltip">{STAT_DEFS[statKey]}</div>
      )}
    </div>
  )

  const breakdown = !isLocked && result
    ? buildBreakdown(instrumentKey, principal, years, rate, slabRate, result)
    : null

  return (
    <div className={`card ${isLocked ? 'locked' : ''} ${isTopPick ? 'top-pick' : ''}`}>

      {/* Card header */}
      <div className="card-header">
        <span className="card-emoji">{cfg.emoji}</span>
        <div className="card-title-wrap">
          <div className="card-title">{cfg.label}</div>
          <span
            className="card-badge"
            style={{ background: cfg.badgeColor + '18', color: cfg.badgeColor }}
          >
            {cfg.taxCategory}
          </span>
          <div className="card-rate-badge">
            {returnRates[instrumentKey] !== undefined && <span className="rate-dot" />}
            {(rate * 100).toFixed(1)}% p.a.{' '}
            {returnRates[instrumentKey] !== undefined ? '(custom)' : '(default)'}
          </div>
        </div>
        {isTopPick && <span className="card-rank">#{rank}</span>}
      </div>

      {isLocked ? (
        <div className="lock-warning">
          ⚠️ {lockInLabel || `${cfg.lockInYears}-yr lock-in`} — extend your horizon
        </div>
      ) : (
        <>
          {/* Primary metric */}
          <div className="card-main-value">{fmtShort(result.postTaxAtSlab)}</div>
          <div className="card-main-label">{getMainLabel(instrumentKey, slabRate, years)}</div>

          {/* Stats grid */}
          <div className="card-stats">
            <div className="stat">
              <StatLabel statKey="nominalCAGR">Nominal CAGR</StatLabel>
              <div className={`stat-value ${nom > NOMINAL_CAGR_GOOD ? 'good' : nom > NOMINAL_CAGR_WARN ? 'warn' : 'bad'}`}>
                {fmtPct(nom)}
              </div>
            </div>
            <div className="stat">
              <StatLabel statKey="realCAGR">Real CAGR</StatLabel>
              <div className={`stat-value ${real > REAL_CAGR_GOOD ? 'good' : real > 0 ? 'warn' : 'bad'}`}>
                {fmtPct(real)}
              </div>
            </div>
            <div className="stat">
              <StatLabel statKey="totalGains">Total Gains</StatLabel>
              <div className="stat-value">{fmtShort(result.totalGains)}</div>
            </div>
            <div className="stat">
              <StatLabel statKey="realPostTax">Real Value</StatLabel>
              <div className="stat-value">{fmtShort(result.realPostTax)}</div>
            </div>
          </div>

          {/* Tax comparison chips */}
          <div className="tax-row">
            <div className="tax-row-values">
              <div className="tax-chip-wrap">
                <span className="tax-chip-sublabel">Your tax</span>
                <span className="tax-chip your">{fmtShort(result.taxAtSlab)}</span>
              </div>
              <div className="tax-chip-wrap">
                <span className="tax-chip-sublabel">vs {TOP_SLAB_PCT}% slab</span>
                <span className="tax-chip top">{fmtShort(result.taxAtTop)}</span>
              </div>
            </div>
          </div>

          {/* Plain-English explanation */}
          <div className="card-explanation">{cfg.explanation}</div>

          {/* Year-by-year accordion */}
          <div className="toggles-row">
            <div className="expand-toggle" onClick={() => setExpanded(e => !e)}>
              <span>{expanded ? '▲' : '▼'}</span>
              <span>{expanded ? 'Hide' : 'Show'} year-by-year</span>
            </div>
            <div className="calc-btn-wrap">
              <button
                className={`calc-btn ${showCalc ? 'active' : ''}`}
                onClick={() => setShowCalc(c => !c)}
              >🧮</button>
              <span className="calc-btn-tip">{showCalc ? 'Hide calculation' : 'Show calculation'}</span>
            </div>
          </div>
          {expanded && (
            <YearlyTable
              principal={principal}
              years={years}
              rate={rate}
              slabRate={slabRate}
              instrumentKey={instrumentKey}
            />
          )}
        </>
      )}

      {/* Inline calculation breakdown accordion */}
      {showCalc && breakdown && (
        <div className="calc-inline">
          <div className="breakdown-steps">
            {breakdown.steps.map((step, i) => (
              <div key={i} className={`breakdown-row ${step.final ? 'final' : ''} ${step.highlight ? 'highlight' : ''}`}>
                <div className="breakdown-row-left">
                  <span className="breakdown-label">{step.label}</span>
                  {step.note && <span className="breakdown-note">{step.note}</span>}
                </div>
                <span className="breakdown-value">{step.value}</span>
              </div>
            ))}
          </div>
          {breakdown.bracketNote && (
            <div className="breakdown-bracket-note">{breakdown.bracketNote}</div>
          )}
        </div>
      )}
    </div>
  )
}
