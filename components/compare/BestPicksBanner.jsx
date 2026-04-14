'use client'

import { INSTRUMENTS }      from '../../lib/instruments.config.js'
import { fmtShort, fmtPct } from '../../lib/formatters.js'

/**
 * Dark banner above the cards grid showing the top 3 ranked instruments.
 *
 * Props:
 *   rankedKeys  — all ranked instrument keys (component slices to top 3)
 *   results     — { [key]: engineResultObject }
 *   principal   — investment amount
 *   years       — horizon
 *   slabRate    — user's slab rate (decimal)
 */
export default function BestPicksBanner({ rankedKeys, results, principal, years, slabRate }) {
  return (
    <div className="best-banner">
      <div className="best-banner-label">
        🏆 Best for you — {fmtShort(principal)} · {years} yrs · {(slabRate * 100).toFixed(0)}% bracket
      </div>
      <div className="best-banner-grid">
        {rankedKeys.slice(0, 3).map((k, i) => {
          const r = results[k]
          return (
            <div className="best-item" key={k}>
              <div className="best-item-rank">#{i + 1} pick</div>
              <div className="best-item-name">
                {INSTRUMENTS[k].emoji} {INSTRUMENTS[k].label}
              </div>
              <div className="best-item-val">{fmtShort(r?.postTaxAtSlab)}</div>
              <div className="best-item-cagr">
                {fmtPct(r?.realCAGR)} real CAGR · {INSTRUMENTS[k].taxCategory}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
