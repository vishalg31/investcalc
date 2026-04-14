'use client'

import { useState }                      from 'react'
import { INSTRUMENTS, INSTRUMENT_ORDER } from '../lib/instruments.config.js'

// Rate input bounds — UI constraints, not tax rules
const RATE_MIN  = 0
const RATE_MAX  = 50   // % display value
const RATE_STEP = 0.5

/**
 * Collapsible panel for overriding expected return rates per instrument.
 * PPF and SGB are government-set (rateEditable: false) — shown as read-only.
 * All other instruments have a number input (0–50%, step 0.5%).
 * An orange dot appears next to any instrument with a custom override.
 *
 * Props:
 *   returnRates  — { [key]: number } — only keys with overrides present
 *   onRateChange — (key, value | null) => void — null resets to default
 *   onResetAll   — () => void — clears all overrides
 */
export default function ReturnRateEditor({ returnRates, onRateChange, onResetAll }) {
  const [open, setOpen] = useState(false)
  const hasCustom = INSTRUMENT_ORDER.some(k => returnRates[k] !== undefined)

  return (
    <div>
      <div className="rate-editor-toggle" onClick={() => setOpen(o => !o)}>
        <span className={`chevron ${open ? 'open' : ''}`}>▼</span>
        <span>Customise expected returns</span>
        {hasCustom && <span className="rate-modified-dot" />}
        {hasCustom && open && (
          <button
            className="reset-all-btn"
            onClick={e => { e.stopPropagation(); onResetAll() }}
          >
            Reset all
          </button>
        )}
      </div>

      {open && (
        <div>
          <div className="rate-editor-grid">
            {INSTRUMENT_ORDER.map(key => {
              const cfg = INSTRUMENTS[key]
              const cur = returnRates[key] ?? cfg.defaultRate
              const mod = returnRates[key] !== undefined

              return (
                <div className="rate-row" key={key}>
                  <div className="rate-row-left">
                    <span className="rate-row-emoji">{cfg.emoji}</span>
                    <span className="rate-row-label">
                      {cfg.label}
                      {mod && <span className="rate-modified-dot" />}
                    </span>
                  </div>
                  <div className="rate-row-right">
                    {cfg.rateEditable ? (
                      <>
                        <input
                          type="number"
                          className="rate-input"
                          value={(cur * 100).toFixed(1)}
                          min={RATE_MIN}
                          max={RATE_MAX}
                          step={RATE_STEP}
                          onChange={e => {
                            const v = parseFloat(e.target.value)
                            if (!isNaN(v) && v >= RATE_MIN && v <= RATE_MAX)
                              onRateChange(key, v / 100)
                          }}
                        />
                        <span className="rate-pct">%</span>
                        {mod && (
                          <button className="rate-reset" onClick={() => onRateChange(key, null)}>
                            ↺
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        {/* CSS class rate-locked-value defined in globals.css */}
                        <span className="rate-locked-value">
                          {(cfg.defaultRate * 100).toFixed(1)}%
                        </span>
                        <span className="rate-locked-label">govt.</span>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="rate-editor-hint">
            ℹ️ PPF and SGB rates are government-set. All others are your estimates — results update instantly.
          </div>
        </div>
      )}
    </div>
  )
}
