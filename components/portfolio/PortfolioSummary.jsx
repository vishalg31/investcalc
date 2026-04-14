'use client'

import { INSTRUMENTS, INSTRUMENT_ORDER } from '../../lib/instruments.config.js'
import { fmtShort, fmtPct }             from '../../lib/formatters.js'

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

/**
 * Dark summary card shown when totalInvested > 0 in Portfolio Builder mode.
 * Displays blended CAGR, total gains, tax paid, and the AllocationBar.
 *
 * Props:
 *   allocations      — { [key]: number }
 *   totalInvested    — number
 *   totalPostTax     — number
 *   totalGains       — number
 *   totalTax         — number
 *   blendedNomCAGR   — number (decimal)
 *   blendedRealCAGR  — number (decimal)
 *   years            — number
 */
export default function PortfolioSummary({
  allocations,
  totalInvested,
  totalPostTax,
  totalGains,
  totalTax,
  blendedNomCAGR,
  blendedRealCAGR,
  years,
}) {
  const taxDrag = totalInvested > 0 ? totalTax / totalInvested : 0

  return (
    <div className="portfolio-summary">
      <div className="portfolio-summary-title">
        📊 Your portfolio · {fmtShort(totalInvested)} invested · {years} yrs
      </div>
      <div className="portfolio-summary-main">{fmtShort(totalPostTax)}</div>
      <div className="portfolio-summary-sub">Total post-tax value · your bracket</div>

      <div className="portfolio-summary-grid">
        <div className="ps-stat">
          <div className="ps-stat-label">Nominal CAGR</div>
          <div className={`ps-stat-value ${blendedNomCAGR > NOM_CAGR_GOOD ? 'good' : blendedNomCAGR > NOM_CAGR_WARN ? 'warn' : 'bad'}`}>
            {fmtPct(blendedNomCAGR)}
          </div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label">Real CAGR</div>
          <div className={`ps-stat-value ${blendedRealCAGR > REAL_CAGR_GOOD ? 'good' : blendedRealCAGR > 0 ? 'warn' : 'bad'}`}>
            {fmtPct(blendedRealCAGR)}
          </div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label">Total Gains</div>
          <div className="ps-stat-value">{fmtShort(totalGains)}</div>
        </div>
        <div className="ps-stat">
          <div className="ps-stat-label">Tax Paid</div>
          <div className={`ps-stat-value ${taxDrag > TAX_DRAG_BAD ? 'bad' : taxDrag > TAX_DRAG_WARN ? 'warn' : 'good'}`}>
            {fmtShort(totalTax)}
          </div>
        </div>
      </div>

      <AllocationBar allocations={allocations} totalInvested={totalInvested} />
    </div>
  )
}
