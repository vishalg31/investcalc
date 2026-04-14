'use client'

import { INSTRUMENTS } from '../../lib/instruments.config.js'
import { fmtShort, fmtPct } from '../../lib/formatters.js'

/**
 * Grid of per-instrument result cards for Portfolio Builder mode.
 * Shown when at least one instrument has an allocation.
 *
 * Props:
 *   activePortfolio  — string[] (instrument keys with amount > 0)
 *   portfolioResults — { [key]: engineResultObject | null }
 *   allocations      — { [key]: number }
 *   totalInvested    — number
 *   totalPostTax     — number
 */
export default function PortfolioBreakdown({
  activePortfolio,
  portfolioResults,
  allocations,
  totalInvested,
  totalPostTax,
}) {
  if (activePortfolio.length === 0) return null

  return (
    <>
      {/* CSS class breakdown-heading adds margin-top: 20px over base section-heading */}
      <div className="section-heading breakdown-heading">Breakdown by instrument</div>
      <div className="port-cards-grid">
        {activePortfolio.map(key => {
          const r   = portfolioResults[key]
          const cfg = INSTRUMENTS[key]
          const amt = allocations[key] || 0

          const pct         = totalInvested > 0 ? Math.round((amt / totalInvested) * 100)                : 0
          const returnShare = totalPostTax  > 0 ? Math.round(((r?.postTaxAtSlab || 0) / totalPostTax) * 100) : 0

          return (
            <div key={key} className="port-card">
              <div className="port-card-header">
                {/* CSS class port-card-emoji sets font-size: 20px */}
                <span className="port-card-emoji">{cfg.emoji}</span>
                <span className="port-card-title">{cfg.label}</span>
                <span className="port-card-alloc">{pct}% · {fmtShort(amt)}</span>
              </div>
              <div className="port-card-stats">
                <div className="port-stat">
                  <div className="port-stat-label">Post-tax</div>
                  <div className="port-stat-value">{fmtShort(r?.postTaxAtSlab)}</div>
                </div>
                <div className="port-stat">
                  <div className="port-stat-label">Real CAGR</div>
                  <div className="port-stat-value">{fmtPct(r?.realCAGR)}</div>
                </div>
                <div className="port-stat">
                  <div className="port-stat-label">Tax paid</div>
                  <div className="port-stat-value">{fmtShort(r?.taxAtSlab)}</div>
                </div>
              </div>
              {/* CSS class port-card-return-share: margin-top:8, font-size:11, color:var(--text3) */}
              <div className="port-card-return-share">
                Generating {returnShare}% of portfolio returns from {pct}% allocation
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
