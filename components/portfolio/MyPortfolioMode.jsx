'use client'

import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { TAX_RULES }                                  from '../../lib/taxRules.config.js'
import { INSTRUMENTS }                                from '../../lib/instruments.config.js'
import { calcFromCurrentValue,
         calcAdditionalLumpsum, calcAdditionalSIP }    from '../../lib/taxEngine.js'
import { generateV2Observations }                     from '../../lib/portfolioObservations.js'
import { decodePortfolio }                            from '../../lib/portfolioEncoder.js'
import { fmtShort, calcCAGR, adjustForInflation }     from '../../lib/formatters.js'

import HoldingInput          from './HoldingInput.jsx'
import HoldingCard           from './HoldingCard.jsx'
import PortfolioSummary      from './PortfolioSummary.jsx'
import ObservationsPanel     from './ObservationsPanel.jsx'
import PortfolioShareButton  from './PortfolioShareButton.jsx'

const MAX_HOLDINGS  = 20
const EQUITY_KEYS   = ['equityMF', 'elss', 'stocks']
const STORAGE_KEY   = 'investcore_myportfolio_v2'

// Stable id generator for React keys
let _nextId = 1
function makeHolding({ addMore: amOverride, ...rest } = {}) {
  return {
    id:           _nextId++,
    name:         '',
    instrument:   'equityMF',
    currentValue: 0,
    xirr:         INSTRUMENTS.equityMF.defaultRate,
    ...rest,
    addMore:      { lumpsum: 0, monthlyAmount: 0, sipMonths: 12, ...amOverride },
  }
}

/**
 * Self-contained My Portfolio mode — owns all V2 state.
 * Each holding carries its own addMore amounts — no global add-more panel.
 */
export default function MyPortfolioMode({
  years,          onYearsChange,
  slabIdx,        onSlabChange,
  slabRate,
  inflation,      inflationInput,
  onInflationStep, onInflationChange, onInflationBlur, onInflationReset,
  onSwitchToBuild,
}) {
  const [holdings,     setHoldings]     = useState([makeHolding()])
  const [loadedBanner, setLoadedBanner] = useState(null) // null | { count, total }
  const isInitialMount = useRef(true)

  // Restore on mount: URL param takes priority, then localStorage
  useEffect(() => {
    const params  = new URLSearchParams(window.location.search)
    const encoded = params.get('portfolio')
    if (encoded) {
      const decoded = decodePortfolio(encoded)
      if (!decoded.error) {
        const restored = decoded.holdings.map(h => makeHolding({
          ...h,
          xirr: h.xirr ?? INSTRUMENTS[h.instrument]?.defaultRate ?? 0.12,
        }))
        setHoldings(restored.length > 0 ? restored : [makeHolding()])
        onSlabChange(decoded.slabIdx)
        onYearsChange(decoded.years)
        const total = decoded.holdings.reduce((s, h) => s + (h.currentValue || 0), 0)
        setLoadedBanner({ count: decoded.holdings.length, total })
      }
      return
    }

    // No URL param — restore from localStorage
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const { holdings: h } = JSON.parse(saved)
        if (h?.length > 0) setHoldings(h.map(holding => makeHolding(holding)))
      }
    } catch {}
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save holdings to localStorage (skip initial mount so restore runs first)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ holdings }))
    } catch {}
  }, [holdings])

  // ── Engine results ─────────────────────────────────────────────────────────

  const results = useMemo(
    () => holdings.map(h =>
      h.currentValue > 0
        ? calcFromCurrentValue(h.instrument, h.currentValue, h.xirr, years, slabRate, inflation)
        : null
    ),
    [holdings, years, slabRate, inflation],
  )

  // ── Portfolio aggregates ───────────────────────────────────────────────────

  const totalCurrentValue = useMemo(
    () => holdings.reduce((s, h) => s + (h.currentValue || 0), 0),
    [holdings],
  )
  const totalPostTax = useMemo(
    () => results.reduce((s, r) => s + (r?.postTaxAtSlab || 0), 0),
    [results],
  )
  const totalGains = useMemo(
    () => results.reduce((s, r) => s + (r?.totalGains || 0), 0),
    [results],
  )
  const totalTax = useMemo(
    () => results.reduce((s, r) => s + (r?.taxAtSlab || 0), 0),
    [results],
  )

  const allocations = useMemo(() => {
    const map = {}
    holdings.forEach(h => {
      if (h.currentValue > 0) map[h.instrument] = (map[h.instrument] || 0) + h.currentValue
    })
    return map
  }, [holdings])

  // Per-holding add-more totals — each holding's addMore computed independently
  const addMoreTotals = useMemo(() => {
    let postTax = 0, gains = 0, tax = 0, hasAny = false
    holdings.forEach(h => {
      if (h.currentValue <= 0) return
      const am = h.addMore
      if (!am) return
      if (am.lumpsum > 0) {
        hasAny = true
        const r = calcAdditionalLumpsum(h.instrument, am.lumpsum, h.xirr, years, slabRate, inflation)
        if (r) { postTax += r.postTaxAtSlab; gains += r.totalGains; tax += r.taxAtSlab }
      }
      if (am.monthlyAmount > 0) {
        hasAny = true
        const r = calcAdditionalSIP(h.instrument, am.monthlyAmount, am.sipMonths, years, h.xirr, slabRate, inflation)
        if (r && !r.sipNotAvailable) { postTax += r.postTaxAtSlab; gains += r.totalGains; tax += r.taxAtSlab }
      }
    })
    return hasAny ? { postTax, gains, tax } : null
  }, [holdings, years, slabRate, inflation])

  const totalAddMoreInvested = useMemo(
    () => holdings.reduce((s, h) => {
      if (h.currentValue <= 0) return s
      const am = h.addMore
      return s + (am?.lumpsum || 0) + (am?.monthlyAmount || 0) * (am?.sipMonths || 12)
    }, 0),
    [holdings],
  )

  const observations = useMemo(
    () => generateV2Observations({
      holdings: holdings.filter(h => h.currentValue > 0),
      results:  results.filter(r => r !== null),
      totalCurrentValue,
      years,
      slabRate,
      inflationRate: inflation,
    }),
    [holdings, results, totalCurrentValue, years, slabRate, inflation],
  )

  const hasEquity = useMemo(
    () => holdings.some(h => EQUITY_KEYS.includes(h.instrument) && h.currentValue > 0),
    [holdings],
  )

  const activeHoldings = holdings.filter(h => h.currentValue > 0)

  // ── Holding handlers ───────────────────────────────────────────────────────

  const addHolding = () => {
    if (holdings.length >= MAX_HOLDINGS) return
    setHoldings(prev => [...prev, makeHolding()])
  }

  const updateHolding = useCallback((idx, updated) => {
    setHoldings(prev => prev.map((h, i) => i === idx ? updated : h))
  }, [])

  const deleteHolding = useCallback((idx) => {
    setHoldings(prev => {
      const next = prev.filter((_, i) => i !== idx)
      return next.length > 0 ? next : [makeHolding()]
    })
  }, [])

  const updateHoldingAddMore = useCallback((idx, field, value) => {
    setHoldings(prev => prev.map((h, i) =>
      i === idx ? { ...h, addMore: { ...h.addMore, [field]: value } } : h
    ))
  }, [])

  const handleClearData = () => {
    localStorage.removeItem(STORAGE_KEY)
    setHoldings([makeHolding()])
    setLoadedBanner(null)
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      {/* URL load banner */}
      {loadedBanner && (
        <div className="portfolio-loaded">
          <span>
            ✅ Portfolio loaded — {loadedBanner.count} holding{loadedBanner.count !== 1 ? 's' : ''}, {fmtShort(loadedBanner.total)} total
          </span>
          <div className="portfolio-loaded-actions">
            <button className="portfolio-loaded-btn" onClick={() => setLoadedBanner(null)}>
              Dismiss
            </button>
            <button className="portfolio-loaded-btn" onClick={() => {
              setHoldings([makeHolding()])
              setLoadedBanner(null)
            }}>
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Shared input panel */}
      <div className="input-panel">
        <div className="input-row">
          <div className="field-group">
            <label className="field-label">My annual income</label>
            <select
              className="select-input"
              value={slabIdx}
              onChange={e => onSlabChange(Number(e.target.value))}
            >
              {TAX_RULES.newRegimeSlabs.map((s, i) => (
                <option key={i} value={i}>{s.label} → {(s.rate * 100).toFixed(0)}%</option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label className="field-label">Projection horizon</label>
            <div className="slider-row">
              <input
                type="range"
                className="slider"
                min={1} max={30} step={1}
                value={years}
                onChange={e => onYearsChange(Number(e.target.value))}
              />
              <span className="slider-value">{years}</span>
              <span className="slider-unit">yrs</span>
            </div>
          </div>
        </div>
        <div className="divider" />
        <div className="field-group">
          <div className="field-label-row">
            <label className="field-label">Expected inflation rate</label>
            <button className="clear-data-btn" onClick={handleClearData}>Clear my data</button>
          </div>
          <div className="inflation-row">
            <div className="inflation-stepper">
              <button className="inflation-step-btn" onClick={() => onInflationStep(-1)}>−</button>
              <input
                type="number"
                className="inflation-input"
                value={inflationInput}
                step={0.5}
                onChange={e => {
                  const raw = e.target.value
                  const v   = parseFloat(raw)
                  onInflationChange(raw, !isNaN(v) ? v : null)
                }}
                onBlur={onInflationBlur}
              />
              <button className="inflation-step-btn" onClick={() => onInflationStep(1)}>+</button>
            </div>
            <span className="slider-unit">% p.a.</span>
            {inflation !== TAX_RULES.inflation.default && (
              <button className="inflation-reset" onClick={onInflationReset}>
                Reset to {(TAX_RULES.inflation.default * 100).toFixed(0)}%
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Holdings entry panel */}
      <div className="portfolio-panel">
        <label className="field-label portfolio-alloc-heading">Your current holdings</label>
        <p style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 14, lineHeight: 1.5 }}>
          We use your current value as the starting point. Future gains are projected forward
          and taxed per instrument rules. Past gains already in your current value are not recalculated.
        </p>
        <div className="holdings-list">
          {holdings.map((h, idx) => (
            <HoldingInput
              key={h.id}
              holding={h}
              result={results[idx]}
              years={years}
              onUpdate={updated => updateHolding(idx, updated)}
              onDelete={() => deleteHolding(idx)}
            />
          ))}
        </div>
        {holdings.length < MAX_HOLDINGS && (
          <button className="add-holding-btn" onClick={addHolding}>
            + Add another holding
          </button>
        )}
      </div>

      {/* Share button — only when holdings have values */}
      {activeHoldings.length > 0 && (
        <div className="share-btn-row">
          <PortfolioShareButton
            holdings={holdings}
            slabIdx={slabIdx}
            years={years}
            inflation={inflation}
          />
        </div>
      )}

      {/* Results — only when at least one holding has a value */}
      {totalCurrentValue > 0 ? (
        <>
          <PortfolioSummary
            allocations={allocations}
            totalInvested={totalCurrentValue + totalAddMoreInvested}
            totalPostTax={totalPostTax + (addMoreTotals?.postTax ?? 0)}
            totalGains={totalGains + (addMoreTotals?.gains ?? 0)}
            totalTax={totalTax + (addMoreTotals?.tax ?? 0)}
            blendedNomCAGR={calcCAGR(totalCurrentValue + totalAddMoreInvested, totalPostTax + (addMoreTotals?.postTax ?? 0), years)}
            blendedRealCAGR={calcCAGR(totalCurrentValue + totalAddMoreInvested, adjustForInflation(totalPostTax + (addMoreTotals?.postTax ?? 0), inflation, years), years)}
            years={years}
            inflation={inflation}
          />

          <ObservationsPanel observations={observations} />

          <div className="holdings-cards-section">
            {activeHoldings.map(h => {
              const idx = holdings.findIndex(hold => hold.id === h.id)
              return (
                <HoldingCard
                  key={h.id}
                  holding={h}
                  result={results[idx]}
                  years={years}
                  slabRate={slabRate}
                  inflationRate={inflation}
                  onAddMoreChange={(field, value) => updateHoldingAddMore(idx, field, value)}
                />
              )
            })}
          </div>

          {hasEquity && activeHoldings.length > 1 && (
            <div className="ltcg-combined-note">
              ⚠️ Combined tax estimates treat each holding's ₹1.25L LTCG exemption independently.
              Actual tax may be higher if total equity gains exceed ₹1.25L in the exit year.
            </div>
          )}
        </>
      ) : (
        <div className="myport-empty">
          <div className="myport-empty-icon">💼</div>
          <div className="myport-empty-title">Add your first holding</div>
          <div className="myport-empty-body">
            Enter the current value and XIRR from your broker app.<br />
            Zerodha, Groww, Kuvera — whatever you use.
          </div>
          {onSwitchToBuild && (
            <button className="mode-nudge" onClick={onSwitchToBuild}>
              Planning new investments? → Build Portfolio
            </button>
          )}
        </div>
      )}
    </>
  )
}
