'use client'

import { INSTRUMENTS, INSTRUMENT_ORDER } from '../../lib/instruments.config.js'
import { amountInWords, formatINR }       from '../../lib/formatters.js'

/**
 * Per-instrument ₹ input grid for Portfolio Builder mode.
 * Row highlights with .has-value border when an amount is entered.
 * Shows a % badge and lock-in warning inline.
 *
 * Props:
 *   allocations   — { [key]: number }
 *   totalInvested — number (sum of all allocations)
 *   years         — number (to detect lock-in mismatches)
 *   onAlloc       — (key, value) => void
 */
export default function AllocationInputs({ allocations, totalInvested, years, onAlloc, onReset }) {
  return (
    <div className="portfolio-panel">
      {/* CSS class portfolio-alloc-heading adds margin-bottom: 12px over base field-label */}
      <label className="field-label portfolio-alloc-heading">
        How much do you want to invest in each instrument?
      </label>
      {totalInvested > 0 && (
        <div className="alloc-total">
          <span className="alloc-total-label">Total</span>
          <span className="alloc-total-amount">{formatINR(totalInvested)}</span>
          <span className="alloc-total-words">{amountInWords(totalInvested)}</span>
          <button className="alloc-reset-btn" onClick={onReset}>Reset</button>
        </div>
      )}
      <div className="portfolio-alloc-grid">
        {INSTRUMENT_ORDER.map(key => {
          const cfg    = INSTRUMENTS[key]
          const val    = allocations[key] || 0
          const hasVal = val > 0
          const pct    = totalInvested > 0 ? Math.round((val / totalInvested) * 100) : 0
          const li     = cfg.lockInYears ?? 0
          const locked = li === 999 || (li > 0 && li > years)

          return (
            <div key={key} className={`alloc-row ${hasVal ? 'has-value' : ''}`}>
              <span className="alloc-emoji">{cfg.emoji}</span>
              <div className="alloc-info">
                <div className="alloc-label">{cfg.label}</div>
                <div className="alloc-sub">
                  {cfg.taxCategory}{locked ? ' · ⚠️ lock-in' : ''}
                </div>
                {hasVal && pct > 0 && (
                  <span className="alloc-pct-badge">{pct}% of portfolio</span>
                )}
              </div>
              <div className="alloc-input-col">
                <div className="alloc-input-wrap">
                  <span className="alloc-prefix">₹</span>
                  <input
                    type="number"
                    className="alloc-input"
                    value={val || ''}
                    placeholder="0"
                    min={0}
                    onChange={e => onAlloc(key, Number(e.target.value) || 0)}
                  />
                </div>
                {hasVal && (
                  <span className="alloc-words">{amountInWords(val)}</span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
