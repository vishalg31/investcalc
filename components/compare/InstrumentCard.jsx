'use client'

import { useState, useEffect }  from 'react'
import { INSTRUMENTS }          from '../../lib/instruments.config.js'
import { TAX_RULES }            from '../../lib/taxRules.config.js'
import { fmtShort, fmtPct }    from '../../lib/formatters.js'
import { buildBreakdown }       from '../../lib/taxBreakdown.js'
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
      <span className="info-tip-wrap">
        <button
          className={`info-btn ${activeTooltip === statKey ? 'active' : ''}`}
          onClick={e => toggleTooltip(statKey, e)}
          aria-label={`What is ${children}?`}
        >i</button>
        {activeTooltip === statKey && (
          <div className="info-tooltip">{STAT_DEFS[statKey]}</div>
        )}
      </span>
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
