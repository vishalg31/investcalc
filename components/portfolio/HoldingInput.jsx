'use client'

import { useState }                       from 'react'
import { INSTRUMENTS, INSTRUMENT_ORDER }  from '../../lib/instruments.config.js'
import { TAX_RULES }                      from '../../lib/taxRules.config.js'
import { fmtShort, amountInWords }        from '../../lib/formatters.js'

const XIRR_LABELS = {
  equityMF: 'XIRR',
  elss:     'XIRR',
  debtMF:   'XIRR',
  stocks:   'Annualised return %',
  nps:      'Annualised return %',
  gold:     'Annualised return %',
  sgb:      'Annualised return %',
  fd:       'Interest rate',
  rd:       'Interest rate',
  ppf:      `Rate (${(TAX_RULES.ppf.rate * 100).toFixed(1)}% — govt. fixed)`,
}

const XIRR_INFO = {
  equityMF: 'XIRR is the annualised return on your fund, accounting for cash flow timing. Find it in your broker app next to each fund.',
  elss:     'XIRR is the annualised return on your ELSS fund. Find it in Zerodha, Groww, or Kuvera next to each fund.',
  debtMF:   'XIRR is the annualised return on your debt fund. Find it in your broker or mutual fund app.',
  stocks:   'The annualised return your stock portfolio is delivering — shown in your broker app as overall return %.',
  nps:      'The annualised return on your NPS corpus — shown in your NPS dashboard or CRA statement.',
  gold:     'The annualised return on your Gold ETF — shown in your broker app.',
  sgb:      'Sovereign Gold Bonds pay 2.5% interest per year. The default 9.5% blends interest + typical capital appreciation.',
  fd:       'The annual interest rate on your Fixed Deposit — shown on your bank statement, net banking, or FD certificate.',
  rd:       'The annual interest rate on your Recurring Deposit — shown in your bank app or passbook.',
  ppf:      'PPF rate is set by the government each quarter. Currently 7.1% p.a. — it cannot be edited here.',
}

const XIRR_STEP = 0.5 // step size in percentage points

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

export default function HoldingInput({ holding, result, years, onUpdate, onDelete }) {
  const [expanded, setExpanded] = useState(!holding.currentValue)

  const cfg         = INSTRUMENTS[holding.instrument]
  const isPPF       = holding.instrument === 'ppf'
  const displayName = holding.name || cfg.label
  const projected   = result?.postTaxAtSlab

  const set = (field, value) => onUpdate({ ...holding, [field]: value })

  const handleInstrumentChange = (newKey) => {
    onUpdate({
      ...holding,
      instrument: newKey,
      xirr: INSTRUMENTS[newKey].defaultRate,
    })
  }

  const stepXirr = (delta) => {
    if (isPPF) return
    const current = (holding.xirr ?? 0) * 100
    const next    = Math.round((current + delta) * 10) / 10
    set('xirr', Math.max(0, Math.min(100, next)) / 100)
  }

  return (
    <div className={`holding-input-card ${holding.currentValue > 0 ? 'has-value' : ''}`}>

      {/* Collapsed header row — always visible */}
      <div className="holding-input-collapsed">
        <div
          className="holding-input-collapsed-left"
          onClick={() => setExpanded(e => !e)}
        >
          <span className="holding-collapsed-emoji">{cfg.emoji}</span>
          <div>
            <div className="holding-collapsed-name">{displayName}</div>
            {!expanded && holding.currentValue > 0 && (
              <div className="holding-collapsed-value">
                ₹{fmtShort(holding.currentValue)} · {(holding.xirr * 100).toFixed(1)}%
                {projected > 0 && (
                  <span className="holding-collapsed-projected">
                    {' '}→ ₹{fmtShort(projected)} in {years} yr{years !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="holding-input-actions">
          <button className="holding-delete-btn" onClick={onDelete}>✕ Remove</button>
          <span
            onClick={() => setExpanded(e => !e)}
            style={{ cursor: 'pointer', fontSize: 12, color: 'var(--text3)', paddingLeft: 4 }}
          >
            {expanded ? '▲' : '▼'}
          </span>
        </div>
      </div>

      {/* Expanded fields */}
      {expanded && (
        <div className="holding-input-grid">

          {/* Nickname — spans full width */}
          <div className="field-group holding-input-name">
            <label className="field-label">Nickname (optional)</label>
            <input
              className="amount-input"
              style={{ fontSize: 15, padding: '10px 12px' }}
              type="text"
              value={holding.name}
              placeholder={`e.g. ${cfg.label}`}
              onChange={e => set('name', e.target.value)}
            />
          </div>

          {/* Instrument type */}
          <div className="field-group">
            <label className="field-label">Instrument type</label>
            <select
              className="select-input"
              value={holding.instrument}
              onChange={e => handleInstrumentChange(e.target.value)}
            >
              {INSTRUMENT_ORDER.map(k => (
                <option key={k} value={k}>
                  {INSTRUMENTS[k].emoji} {INSTRUMENTS[k].label}
                </option>
              ))}
            </select>
          </div>

          {/* Current value */}
          <div className="field-group">
            <label className="field-label">Current value (from your broker app)</label>
            <div className="amount-input-wrap">
              <span className="prefix">₹</span>
              <input
                className="amount-input"
                type="number"
                value={holding.currentValue || ''}
                placeholder="0"
                min={0}
                onChange={e => set('currentValue', Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            {holding.currentValue > 0 && (
              <span className="amount-hint">{amountInWords(holding.currentValue)}</span>
            )}
          </div>

          {/* XIRR / return rate */}
          <div className="field-group">
            <div className="xirr-label-row">
              <label className="holding-xirr-label">
                {XIRR_LABELS[holding.instrument] ?? 'XIRR'}
              </label>
              <InfoTip text={XIRR_INFO[holding.instrument] ?? XIRR_INFO.equityMF} />
            </div>
            <div className="xirr-stepper-row">
              <div className="inflation-stepper">
                <button
                  className="inflation-step-btn"
                  onClick={() => stepXirr(-XIRR_STEP)}
                  disabled={isPPF}
                >−</button>
                <input
                  className="xirr-input"
                  type="number"
                  value={isPPF
                    ? (TAX_RULES.ppf.rate * 100).toFixed(1)
                    : ((holding.xirr ?? 0) * 100).toFixed(1)
                  }
                  disabled={isPPF}
                  step={0.1}
                  min={0}
                  max={100}
                  onChange={e => {
                    const v = parseFloat(e.target.value)
                    if (!isNaN(v)) set('xirr', v / 100)
                  }}
                />
                <button
                  className="inflation-step-btn"
                  onClick={() => stepXirr(XIRR_STEP)}
                  disabled={isPPF}
                >+</button>
              </div>
              <span className="slider-unit">% p.a.</span>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}
