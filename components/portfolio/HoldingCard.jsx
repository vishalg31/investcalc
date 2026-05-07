'use client'

import { useState }           from 'react'
import { INSTRUMENTS }        from '../../lib/instruments.config.js'
import { fmtShort, fmtPct, amountInWords } from '../../lib/formatters.js'
import { buildBreakdown }     from '../../lib/taxBreakdown.js'
import AddMorePanel           from './AddMorePanel.jsx'
import SensitivityTable       from './SensitivityTable.jsx'

const NOM_CAGR_GOOD  = 0.08
const NOM_CAGR_WARN  = 0.05
const REAL_CAGR_GOOD = 0.03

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

/**
 * Result card for a single My Portfolio holding.
 * Right column: clickable "+" trigger → inline add-more form + results.
 * addMore state lives on the holding object; changes flow up via onAddMoreChange.
 */
export default function HoldingCard({ holding, result, years, slabRate, inflationRate, onAddMoreChange }) {
  const cfg         = INSTRUMENTS[holding.instrument]
  const displayName = holding.name || cfg.label
  const nom         = result?.nominalCAGR
  const real        = result?.realCAGR
  const am          = holding.addMore ?? { lumpsum: 0, monthlyAmount: 0, sipMonths: 12 }

  const [addMoreOpen, setAddMoreOpen] = useState(
    (am.lumpsum || 0) > 0 || (am.monthlyAmount || 0) > 0
  )
  const [showCalc, setShowCalc] = useState(false)

  const breakdown = result
    ? buildBreakdown(holding.instrument, holding.currentValue, years, holding.xirr, slabRate, result)
    : null

  return (
    <div className="holding-card">

      {/* Card header */}
      <div className="holding-card-header">
        <span style={{ fontSize: 20, flexShrink: 0 }}>{cfg.emoji}</span>
        <div className="holding-card-name">{displayName}</div>
        <div className="holding-card-meta">
          {fmtShort(holding.currentValue)}
          {am.lumpsum > 0 && ` + ${fmtShort(am.lumpsum)} lump sum`}
          {am.monthlyAmount > 0 && ` + ${fmtShort(am.monthlyAmount)}/mo SIP`}
          {' · '}{(holding.xirr * 100).toFixed(1)}% p.a.
        </div>
      </div>

      {/* Two-column body */}
      <div className="holding-card-body">

        {/* Left — existing holding projection */}
        <div className="holding-col holding-col-left">
          <div className="holding-col-title">Existing holding</div>
          <div className="holding-col-context">
            {fmtShort(holding.currentValue)} at {(holding.xirr * 100).toFixed(1)}% for {years} yr{years !== 1 ? 's' : ''}
          </div>
          <div className="holding-col-main">{fmtShort(result?.postTaxAtSlab ?? 0)}</div>
          <div className="holding-col-sub">
            Post-tax in {years} yr{years !== 1 ? 's' : ''} · your bracket
          </div>

          <div className="holding-col-stats">
            <div className="h-stat">
              <div className="h-stat-label-row">
                <span>Nominal CAGR</span>
                <InfoTip text="Post-tax annualised return on this holding, before adjusting for inflation. Green = above 8%, amber = 5–8%, red = below 5%." />
              </div>
              <div className={`h-stat-value ${nom > NOM_CAGR_GOOD ? 'good' : nom > NOM_CAGR_WARN ? 'warn' : 'bad'}`}>
                {fmtPct(nom)}
              </div>
            </div>
            <div className="h-stat">
              <div className="h-stat-label-row">
                <span>Real CAGR</span>
                <InfoTip text="Nominal CAGR minus inflation — your actual purchasing power gain per year. If this is negative, your investment is losing real value." />
              </div>
              <div className={`h-stat-value ${real > REAL_CAGR_GOOD ? 'good' : real > 0 ? 'warn' : 'bad'}`}>
                {fmtPct(real)}
              </div>
            </div>
            <div className="h-stat">
              <div className="h-stat-label">Gains</div>
              <div className="h-stat-value">{fmtShort(result?.totalGains ?? 0)}</div>
            </div>
            <div className="h-stat">
              <div className="h-stat-label">Tax</div>
              <div className="h-stat-value">{fmtShort(result?.taxAtSlab ?? 0)}</div>
            </div>
          </div>
        </div>

        {/* Right — add more (trigger → inline form + results) */}
        <div className="holding-col holding-col-right">
          {!addMoreOpen ? (
            <button className="add-more-trigger" onClick={() => setAddMoreOpen(true)}>
              <span className="add-more-trigger-icon">+</span>
              <div className="add-more-trigger-content">
                <div className="add-more-trigger-title">Add more money?</div>
                <div className="add-more-trigger-sub">
                  Tap to model a lump sum or monthly SIP alongside this holding.
                </div>
              </div>
            </button>
          ) : (
            <>
              <div className="add-more-form-header">
                <div className="holding-col-title">If you add more</div>
                <button className="add-more-close-btn" onClick={() => setAddMoreOpen(false)}>×</button>
              </div>

              <div className="add-more-inline-inputs">
                <div className="add-more-inline-row">
                  <label className="field-label">Lump sum</label>
                  <div className="amount-input-wrap">
                    <span className="prefix">₹</span>
                    <input
                      type="number"
                      className="amount-input"
                      value={am.lumpsum || ''}
                      placeholder="0"
                      min={0}
                      onChange={e => onAddMoreChange('lumpsum', Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  {am.lumpsum > 0 && <span className="amount-hint">{amountInWords(am.lumpsum)}</span>}
                </div>
                <div className="add-more-inline-row">
                  <label className="field-label">Monthly SIP</label>
                  <div className="amount-input-wrap">
                    <span className="prefix">₹</span>
                    <input
                      type="number"
                      className="amount-input"
                      value={am.monthlyAmount || ''}
                      placeholder="0"
                      min={0}
                      onChange={e => onAddMoreChange('monthlyAmount', Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  {am.monthlyAmount > 0 && <span className="amount-hint">{amountInWords(am.monthlyAmount)}</span>}
                </div>
                {am.monthlyAmount > 0 && (
                  <div className="add-more-inline-row">
                    <label className="field-label">SIP duration</label>
                    <div className="slider-row">
                      <input
                        type="range"
                        className="slider"
                        min={1} max={120} step={1}
                        value={am.sipMonths}
                        onChange={e => onAddMoreChange('sipMonths', Number(e.target.value))}
                      />
                      <span className="slider-value">{am.sipMonths}</span>
                      <span className="slider-unit">mo</span>
                    </div>
                  </div>
                )}
              </div>

              <AddMorePanel
                holding={holding}
                addMore={am}
                years={years}
                slabRate={slabRate}
                inflationRate={inflationRate}
              />
            </>
          )}
        </div>

      </div>

      {/* Calc breakdown toggle */}
      {result && breakdown && (
        <>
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
        </>
      )}

      {/* Sensitivity table — expandable */}
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
        <SensitivityTable
          holding={holding}
          slabRate={slabRate}
          inflationRate={inflationRate}
        />
      </div>

    </div>
  )
}
