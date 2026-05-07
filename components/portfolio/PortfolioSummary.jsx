'use client'

import { useState }                      from 'react'
import { INSTRUMENTS, INSTRUMENT_ORDER } from '../../lib/instruments.config.js'
import { fmtShort, fmtPct, adjustForInflation } from '../../lib/formatters.js'

// Colour palette for allocation bar segments — one per instrument slot
const SEG_COLORS = [
  '#c8441a', '#2d6a4f', '#b7791f', '#1d4ed8',
  '#7c3d12', '#065f46', '#6d28d9', '#0e7490',
  '#be185d', '#374151',
]

// CAGR colour thresholds — UI relevance bounds, not tax rules
const NOM_CAGR_GOOD  = 0.08
const NOM_CAGR_WARN  = 0.05
const REAL_CAGR_GOOD = 0.03
// Tax-drag thresholds as a fraction of invested capital
const TAX_DRAG_BAD   = 0.15
const TAX_DRAG_WARN  = 0.08

/**
 * Segmented horizontal bar showing each active instrument's allocation share.
 * Inline style on each segment is intentional — colors come from SEG_COLORS palette.
 * Returns null when nothing is invested.
 */
function AllocationBar({ allocations, totalInvested }) {
  const active = INSTRUMENT_ORDER.filter(k => (allocations[k] || 0) > 0)
  if (!totalInvested || active.length === 0) return null

  return (
    <div className="alloc-bar-wrap">
      <div className="alloc-bar-label">Allocation breakdown</div>
      <div className="alloc-bar">
        {active.map((k, i) => (
          <div
            key={k}
            className="alloc-bar-seg"
            style={{
              flex:       (allocations[k] || 0) / totalInvested,
              background: SEG_COLORS[i % SEG_COLORS.length],
              minWidth:   4,
            }}
          />
        ))}
      </div>
      <div className="alloc-legend">
        {active.map((k, i) => (
          <div key={k} className="alloc-legend-item">
            {/* Inline background is intentional — dynamic palette value */}
            <div
              className="alloc-legend-dot"
              style={{ background: SEG_COLORS[i % SEG_COLORS.length] }}
            />
            {INSTRUMENTS[k].emoji} {INSTRUMENTS[k].label} ·{' '}
            {Math.round(((allocations[k] || 0) / totalInvested) * 100)}%
          </div>
        ))}
      </div>
    </div>
  )
}

const STAT_TIPS = {
  nomCAGR:   'Post-tax annualised return on your portfolio, before adjusting for inflation. Green = above 8%, amber = 5–8%, red = below 5%.',
  realCAGR:  'Nominal CAGR minus inflation — your actual purchasing power gain per year. Negative means inflation is eroding your wealth.',
  gains:     'Total profit across all holdings — final post-tax corpus minus everything you invested.',
  tax:       'Total tax paid across all holdings, each taxed per its own instrument rules (LTCG, slab rate, EEE, etc.).',
}

function InfoTip({ text }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="info-tip-wrap">
      <button className="info-btn" onClick={() => setOpen(o => !o)} title="What is this?">i</button>
      {open && (
        <div className="info-tooltip">
          {text}
          <button className="info-tooltip-close" onClick={() => setOpen(false)}>✕</button>
        </div>
      )}
    </span>
  )
}

export default function PortfolioSummary({
  allocations,
  totalInvested,
  totalPostTax,
  totalGains,
  totalTax,
  blendedNomCAGR,
  blendedRealCAGR,
  years,
  inflation,
}) {
  const [showCalc, setShowCalc] = useState(false)
  const taxDrag = totalInvested > 0 ? totalTax / totalInvested : 0
  const grossValue  = totalInvested + totalGains
  const realPostTax = inflation != null ? adjustForInflation(totalPostTax, inflation, years) : null

  return (
    <div className="portfolio-summary">
      <div className="portfolio-summary-title">📊 Your portfolio · {years} yrs</div>
      <div className="portfolio-summary-invested">{fmtShort(totalInvested)} invested</div>
      <div className="portfolio-summary-main">{fmtShort(totalPostTax)}</div>
      <div className="portfolio-summary-sub">Total post-tax value · your bracket</div>

      <div className="portfolio-summary-grid">
        <div className="ps-stat">
          <div className="ps-stat-label-row">
            <span>Nominal CAGR</span><InfoTip text={STAT_TIPS.nomCAGR} />
          </div>
          <div className={`ps-stat-value ${blendedNomCAGR > NOM_CAGR_GOOD ? 'good' : blendedNomCAGR > NOM_CAGR_WARN ? 'warn' : 'bad'}`}>
            {fmtPct(blendedNomCAGR)}
          </div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label-row">
            <span>Real CAGR</span><InfoTip text={STAT_TIPS.realCAGR} />
          </div>
          <div className={`ps-stat-value ${blendedRealCAGR > REAL_CAGR_GOOD ? 'good' : blendedRealCAGR > 0 ? 'warn' : 'bad'}`}>
            {fmtPct(blendedRealCAGR)}
          </div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label-row">
            <span>Total Gains</span><InfoTip text={STAT_TIPS.gains} />
          </div>
          <div className="ps-stat-value">{fmtShort(totalGains)}</div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label-row">
            <span>Tax Paid</span><InfoTip text={STAT_TIPS.tax} />
          </div>
          <div className={`ps-stat-value ${taxDrag > TAX_DRAG_BAD ? 'bad' : taxDrag > TAX_DRAG_WARN ? 'warn' : 'good'}`}>
            {fmtShort(totalTax)}
          </div>
        </div>
      </div>

      <AllocationBar allocations={allocations} totalInvested={totalInvested} />

      {/* Aggregate calc breakdown */}
      <div className="toggles-row" style={{ marginTop: 14 }}>
        <div style={{ flex: 1 }} />
        <div className="calc-btn-wrap">
          <button
            className={`calc-btn ${showCalc ? 'active' : ''}`}
            onClick={() => setShowCalc(c => !c)}
          >🧮</button>
          <span className="calc-btn-tip">{showCalc ? 'Hide calculation' : 'Show calculation'}</span>
        </div>
      </div>
      {showCalc && (
        <div className="calc-inline">
          <div className="breakdown-steps">
            <div className="breakdown-row">
              <div className="breakdown-row-left">
                <span className="breakdown-label">Invested capital</span>
              </div>
              <span className="breakdown-value">{fmtShort(totalInvested)}</span>
            </div>
            <div className="breakdown-row">
              <div className="breakdown-row-left">
                <span className="breakdown-label">Gross value before tax</span>
                <span className="breakdown-note">Principal + all future gains</span>
              </div>
              <span className="breakdown-value">{fmtShort(grossValue)}</span>
            </div>
            <div className="breakdown-row">
              <div className="breakdown-row-left">
                <span className="breakdown-label">Total gains</span>
              </div>
              <span className="breakdown-value">{fmtShort(totalGains)}</span>
            </div>
            <div className="breakdown-row highlight">
              <div className="breakdown-row-left">
                <span className="breakdown-label">Tax paid (all holdings)</span>
                <span className="breakdown-note">Each holding taxed per its instrument rules</span>
              </div>
              <span className="breakdown-value">−{fmtShort(totalTax)}</span>
            </div>
            <div className="breakdown-row final">
              <div className="breakdown-row-left">
                <span className="breakdown-label">Post-tax value</span>
              </div>
              <span className="breakdown-value">{fmtShort(totalPostTax)}</span>
            </div>
            {realPostTax != null && (
              <div className="breakdown-row">
                <div className="breakdown-row-left">
                  <span className="breakdown-label">Real value (today's ₹)</span>
                  <span className="breakdown-note">Inflation-adjusted purchasing power · {(inflation * 100).toFixed(1)}% p.a.</span>
                </div>
                <span className="breakdown-value">{fmtShort(realPostTax)}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
