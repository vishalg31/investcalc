'use client'

import { useState, useMemo, useEffect } from 'react'
import { TAX_RULES }                   from '../lib/taxRules.config.js'
import { INSTRUMENTS, INSTRUMENT_ORDER } from '../lib/instruments.config.js'
import { runEngine }                   from '../lib/taxEngine.js'
import { generateObservations }        from '../lib/portfolioObservations.js'
import { amountInWords, calcCAGR, adjustForInflation } from '../lib/formatters.js'
import ReturnRateEditor                from '../components/ReturnRateEditor.jsx'
import BestPicksBanner                 from '../components/compare/BestPicksBanner.jsx'
import InstrumentCard                  from '../components/compare/InstrumentCard.jsx'
import TaxHarvestExplainer             from '../components/compare/TaxHarvestExplainer.jsx'
import AllocationInputs                from '../components/portfolio/AllocationInputs.jsx'
import PortfolioSummary                from '../components/portfolio/PortfolioSummary.jsx'
import ObservationsPanel               from '../components/portfolio/ObservationsPanel.jsx'
import PortfolioBreakdown              from '../components/portfolio/PortfolioBreakdown.jsx'
import MyPortfolioMode                 from '../components/portfolio/MyPortfolioMode.jsx'

// ── Portfolio templates (₹10L base — user adjusts after applying) ─────────────
const PORTFOLIO_TEMPLATES = [
  {
    id:    'balanced',
    emoji: '⚖️',
    name:  'Balanced Growth',
    desc:  '60% equity · 20% debt · 10% gold · 10% PPF',
    alloc: { equityMF: 600000, debtMF: 200000, gold: 100000, ppf: 100000 },
  },
  {
    id:    'aggressive',
    emoji: '🚀',
    name:  'Aggressive',
    desc:  '70% equity MF · 10% ELSS · 10% NPS · 10% debt',
    alloc: { equityMF: 700000, elss: 100000, nps: 100000, debtMF: 100000 },
  },
  {
    id:    'gold-heavy',
    emoji: '🪙',
    name:  'Gold-Heavy',
    desc:  '50% equity · 25% gold & SGB · 15% debt · 10% PPF',
    alloc: { equityMF: 400000, stocks: 100000, sgb: 150000, gold: 100000, debtMF: 150000, ppf: 100000 },
  },
]

export default function InvestCalc() {
  // ── State ──────────────────────────────────────────────────────────────────
  const [mode,        setMode]        = useState('compare')   // 'compare' | 'portfolio' | 'myportfolio'

  // Persist active tab across refreshes. ?portfolio= share links always land on My Portfolio.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('portfolio')) {
      setMode('myportfolio')
    } else {
      const saved = sessionStorage.getItem('investcore_tab')
      if (saved) setMode(saved)
    }
  }, [])

  const handleSetMode = (newMode) => {
    setMode(newMode)
    sessionStorage.setItem('investcore_tab', newMode)
  }
  const [principal,   setPrincipal]   = useState(500000)
  const [years,       setYears]       = useState(10)
  const [slabIdx,     setSlabIdx]     = useState(4)
  const [returnRates, setReturnRates] = useState({})
  const [allocations, setAllocations] = useState({})
  const [inflation,     setInflation]     = useState(TAX_RULES.inflation.default)
  // Separate display string so typing intermediate values (e.g. "1" on the way to "10")
  // doesn't get rejected by the range check and snap the input back to the old value
  const [inflationInput, setInflationInput] = useState(
    (TAX_RULES.inflation.default * 100).toFixed(1)
  )

  const slabRate = TAX_RULES.newRegimeSlabs[slabIdx].rate

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleAlloc = (key, val) => {
    setAllocations(prev => {
      const next = { ...prev }
      if (!val || val <= 0) delete next[key]; else next[key] = val
      return next
    })
  }

  const handleRateChange = (key, val) => {
    setReturnRates(prev => {
      const next = { ...prev }
      if (val === null) delete next[key]; else next[key] = val
      return next
    })
  }

  // ── Compare mode ──────────────────────────────────────────────────────────
  const compareResults = useMemo(() => {
    const out = {}
    INSTRUMENT_ORDER.forEach(k => {
      out[k] = runEngine(k, principal, years, slabRate, inflation, returnRates)
    })
    return out
  }, [principal, years, slabRate, inflation, returnRates])

  // rankedFixed: instruments whose lock-in is satisfied at the current horizon
  // li===0 means no lock-in (always eligible); li===999 means perpetual lock-in (never eligible)
  const rankedFixed = useMemo(() => INSTRUMENT_ORDER
    .filter(k => { const li = INSTRUMENTS[k].lockInYears ?? 0; return li === 0 || (li !== 999 && li <= years) })
    .sort((a, b) => (compareResults[b]?.realCAGR ?? -99) - (compareResults[a]?.realCAGR ?? -99)),
    [compareResults, years])

  const rankMap = useMemo(() => {
    const m = {}; rankedFixed.forEach((k, i) => { m[k] = i + 1 }); return m
  }, [rankedFixed])

  // Harvest saving: LTCG tax avoided by annual sell-and-rebuy up to the exemption limit
  const harvestSaving = useMemo(() => {
    const eKey = ['equityMF', 'elss', 'stocks'].find(k => (INSTRUMENTS[k].lockInYears ?? 0) <= years)
    if (!eKey) return 0
    const rate = returnRates[eKey] ?? INSTRUMENTS[eKey].defaultRate
    let corpus = principal
    let saving = 0
    const { exemptionLimit, rate: ltcgRate } = TAX_RULES.ltcg.equity
    for (let y = 0; y < years; y++) {
      corpus = corpus * (1 + rate)
      if (corpus - principal > exemptionLimit)
        saving += exemptionLimit * ltcgRate * (1 + TAX_RULES.cess)
    }
    return saving
  }, [principal, years, returnRates])

  // ── Portfolio mode ────────────────────────────────────────────────────────
  const portfolioResults = useMemo(() => {
    const out = {}
    INSTRUMENT_ORDER.forEach(k => {
      const amt = allocations[k] || 0
      out[k] = amt > 0 ? runEngine(k, amt, years, slabRate, inflation, returnRates) : null
    })
    return out
  }, [allocations, years, slabRate, inflation, returnRates])

  const totalInvested   = useMemo(() => INSTRUMENT_ORDER.reduce((s, k) => s + (allocations[k] || 0), 0), [allocations])
  const totalPostTax    = useMemo(() => INSTRUMENT_ORDER.reduce((s, k) => s + (portfolioResults[k]?.postTaxAtSlab || 0), 0), [portfolioResults])
  const totalTax        = useMemo(() => INSTRUMENT_ORDER.reduce((s, k) => s + (portfolioResults[k]?.taxAtSlab    || 0), 0), [portfolioResults])
  const totalGains      = useMemo(() => INSTRUMENT_ORDER.reduce((s, k) => s + (portfolioResults[k]?.totalGains   || 0), 0), [portfolioResults])
  const blendedNomCAGR  = useMemo(() => calcCAGR(totalInvested, totalPostTax, years),                                      [totalInvested, totalPostTax, years])
  const blendedRealCAGR = useMemo(() => calcCAGR(totalInvested, adjustForInflation(totalPostTax, inflation, years), years), [totalInvested, totalPostTax, inflation, years])

  const observations = useMemo(
    () => generateObservations({ allocations, results: portfolioResults, totalInvested, years, slabRate, inflationRate: inflation }),
    [allocations, portfolioResults, totalInvested, years, slabRate, inflation]
  )

  const activePortfolio = INSTRUMENT_ORDER.filter(k => (allocations[k] || 0) > 0)

  // ── Compare mode sort ─────────────────────────────────────────────────────
  const [sortBy, setSortBy] = useState('realCAGR')

  // Non-locked instruments sorted by the chosen metric; locked always at the end
  const displayOrder = useMemo(() => {
    const getMetric = k => {
      const r = compareResults[k]
      if (!r) return -Infinity
      return { realCAGR: r.realCAGR, nominalCAGR: r.nominalCAGR, totalGains: r.totalGains, realPostTax: r.realPostTax }[sortBy] ?? -99
    }
    const unlocked = INSTRUMENT_ORDER.filter(k => { const li = INSTRUMENTS[k].lockInYears ?? 0; return li === 0 || (li !== 999 && li <= years) })
    const locked   = INSTRUMENT_ORDER.filter(k => { const li = INSTRUMENTS[k].lockInYears ?? 0; return li === 999 || (li > 0 && li > years) })
    return [...unlocked.sort((a, b) => getMetric(b) - getMetric(a)), ...locked]
  }, [compareResults, years, sortBy])

  const handleInflationReset = () => {
    setInflation(TAX_RULES.inflation.default)
    setInflationInput((TAX_RULES.inflation.default * 100).toFixed(1))
  }

  // ── Shared JSX blocks ────────────────────────────────────────────────────
  // Inflation input row — identical in both modes.
  // inflationInput holds the raw typed string so intermediate keystrokes
  // (e.g. "1" on the way to "10") aren't rejected and don't snap back.
  // The committed inflation state only updates when the value is in range.
  // On blur the display snaps to the last committed value.
  const handleInflationStep = (delta) => {
    const next = Math.round((inflation * 100 + delta) * 10) / 10
    if (next < TAX_RULES.inflation.min * 100 || next > TAX_RULES.inflation.max * 100) return
    setInflation(next / 100)
    setInflationInput(next.toFixed(1))
  }

  const inflationField = (
    <div className="field-group">
      <label className="field-label">Expected inflation rate</label>
      <div className="inflation-row">
        <div className="inflation-stepper">
          <button className="inflation-step-btn" onClick={() => handleInflationStep(-1)}>−</button>
          <input
            type="number"
            className="inflation-input"
            value={inflationInput}
            step={0.5}
            onChange={e => {
              const raw = e.target.value
              setInflationInput(raw)
              const v = parseFloat(raw)
              if (!isNaN(v) && v >= TAX_RULES.inflation.min * 100 && v <= TAX_RULES.inflation.max * 100)
                setInflation(v / 100)
            }}
            onBlur={() => setInflationInput((inflation * 100).toFixed(1))}
          />
          <button className="inflation-step-btn" onClick={() => handleInflationStep(1)}>+</button>
        </div>
        <span className="slider-unit">% p.a.</span>
        {inflation !== TAX_RULES.inflation.default && (
          <button className="inflation-reset" onClick={handleInflationReset}>
            Reset to {(TAX_RULES.inflation.default * 100).toFixed(0)}%
          </button>
        )}
        <span className="inflation-desc">
          Real returns adjust your gains for this inflation. Your ₹10L today becomes ₹{(10 * Math.pow(1 + inflation, years)).toFixed(1)}L in {years} yrs just to break even.
        </span>
      </div>
    </div>
  )

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="app">

      {/* Header */}
      <div className="header">
        <div className="header-eyebrow">FY {TAX_RULES.fy} · Indian Tax Rules</div>
        <h1 className="header-title">InvestCore</h1>
        <h2 className="header-sub-heading">Where should your <em>money grow?</em></h2>
        <p className="header-sub">
          Compare every major Indian investment instrument side-by-side, or build your
          portfolio and see post-tax returns.
        </p>
      </div>

      {/* Mode tabs */}
      <div className="mode-tabs">
        <div
          className={`mode-tab ${mode === 'compare' ? 'active' : ''}`}
          onClick={() => handleSetMode('compare')}
        >
          <span className="tab-icon">📊</span>
          <span className="tab-main">Compare All</span>
          <span className="tab-sub">explore instruments</span>
        </div>
        <div
          className={`mode-tab ${mode === 'portfolio' ? 'active' : ''}`}
          onClick={() => handleSetMode('portfolio')}
        >
          <span className="tab-icon">🏗️</span>
          <span className="tab-main">Build Portfolio</span>
          <span className="tab-sub">invest new money</span>
        </div>
        <div
          className={`mode-tab ${mode === 'myportfolio' ? 'active' : ''}`}
          onClick={() => handleSetMode('myportfolio')}
        >
          <span className="tab-icon">💼</span>
          <span className="tab-main">My Portfolio</span>
          <span className="tab-sub">track your holdings</span>
        </div>
      </div>

      {/* ── COMPARE MODE ──────────────────────────────────────────────────── */}
      {mode === 'compare' && (
        <>
          {/* Input panel */}
          <div className="input-panel">
            <div className="input-row">
              <div className="field-group">
                <label className="field-label">I want to invest</label>
                <div className="amount-input-wrap">
                  <span className="prefix">₹</span>
                  <input
                    type="number"
                    className="amount-input"
                    value={principal || ''}
                    placeholder="0"
                    onChange={e => setPrincipal(Math.max(0, Number(e.target.value) || 0))}
                  />
                  {principal > 0 && (
                    <button className="amount-clear-btn" onClick={() => setPrincipal(0)}>✕</button>
                  )}
                </div>
                <span className="amount-hint">
                  {principal > 0 ? amountInWords(principal) : 'Enter an amount'}
                </span>
              </div>
              <div className="field-group">
                <label className="field-label">My annual income</label>
                <select
                  className="select-input"
                  value={slabIdx}
                  onChange={e => setSlabIdx(Number(e.target.value))}
                >
                  {TAX_RULES.newRegimeSlabs.map((s, i) => (
                    <option key={i} value={i}>{s.label} → {(s.rate * 100).toFixed(0)}%</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divider" />

            <div className="field-group">
              <label className="field-label">Investment horizon</label>
              <div className="slider-row">
                <input
                  type="range"
                  className="slider"
                  min={1} max={30} step={1}
                  value={years}
                  onChange={e => setYears(Number(e.target.value))}
                />
                <span className="slider-value">{years}</span>
                <span className="slider-unit">yrs</span>
              </div>
            </div>

            <div className="divider" />
            {inflationField}
            <div className="divider" />

            <ReturnRateEditor
              returnRates={returnRates}
              onRateChange={handleRateChange}
              onResetAll={() => setReturnRates({})}
            />
          </div>

          {/* Best picks banner */}
          {rankedFixed.length >= 3 && principal > 0 && (
            <BestPicksBanner
              rankedKeys={rankedFixed}
              results={compareResults}
              principal={principal}
              years={years}
              slabRate={slabRate}
            />
          )}

          {/* All instruments grid */}
          <div className="section-heading-row">
            <span className="section-heading-text">All instruments</span>
            <div className="sort-tabs">
              {[
                { key: 'realCAGR',    label: 'Real CAGR'  },
                { key: 'nominalCAGR', label: 'Nominal'     },
                { key: 'totalGains',  label: 'Gains'       },
                { key: 'realPostTax', label: 'Real Value'  },
              ].map(opt => (
                <button
                  key={opt.key}
                  className={`sort-tab ${sortBy === opt.key ? 'active' : ''}`}
                  onClick={() => setSortBy(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="cards-grid">
            {displayOrder.map(key => {
              const cfg    = INSTRUMENTS[key]
              const li     = cfg.lockInYears ?? 0
              const locked = li === 999 || (li > 0 && li > years)
              return (
                <InstrumentCard
                  key={key}
                  instrumentKey={key}
                  result={compareResults[key]}
                  rank={rankMap[key] ?? 99}
                  isLocked={locked}
                  lockInLabel={cfg.lockInLabel}
                  principal={principal}
                  years={years}
                  slabRate={slabRate}
                  returnRates={returnRates}
                />
              )
            })}
          </div>

          {/* Tax harvest callout */}
          <TaxHarvestExplainer harvestSaving={harvestSaving} />
        </>
      )}

      {/* ── PORTFOLIO MODE ─────────────────────────────────────────────────── */}
      {mode === 'portfolio' && (
        <>
          {/* Input panel — no principal field, allocations come from per-instrument inputs */}
          <div className="input-panel">
            <div className="input-row">
              <div className="field-group">
                <label className="field-label">My annual income</label>
                <select
                  className="select-input"
                  value={slabIdx}
                  onChange={e => setSlabIdx(Number(e.target.value))}
                >
                  {TAX_RULES.newRegimeSlabs.map((s, i) => (
                    <option key={i} value={i}>{s.label} → {(s.rate * 100).toFixed(0)}%</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Investment horizon</label>
                <div className="slider-row">
                  <input
                    type="range"
                    className="slider"
                    min={1} max={30} step={1}
                    value={years}
                    onChange={e => setYears(Number(e.target.value))}
                  />
                  <span className="slider-value">{years}</span>
                  <span className="slider-unit">yrs</span>
                </div>
              </div>
            </div>

            <div className="divider" />
            {inflationField}
            <div className="divider" />

            <ReturnRateEditor
              returnRates={returnRates}
              onRateChange={handleRateChange}
              onResetAll={() => setReturnRates({})}
            />
          </div>

          {/* Quick-start templates */}
          <div className="template-strip">
            <div className="template-strip-label">Start with a template · based on ₹10L</div>
            <div className="template-cards">
              {PORTFOLIO_TEMPLATES.map(t => (
                <button
                  key={t.id}
                  className="template-card"
                  onClick={() => setAllocations(t.alloc)}
                >
                  <span className="template-card-emoji">{t.emoji}</span>
                  <span className="template-card-name">{t.name}</span>
                  <span className="template-card-desc">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Per-instrument allocation inputs */}
          <AllocationInputs
            allocations={allocations}
            totalInvested={totalInvested}
            years={years}
            onAlloc={handleAlloc}
            onReset={() => setAllocations({})}
          />

          {totalInvested > 0 ? (
            <>
              <PortfolioSummary
                allocations={allocations}
                totalInvested={totalInvested}
                totalPostTax={totalPostTax}
                totalGains={totalGains}
                totalTax={totalTax}
                blendedNomCAGR={blendedNomCAGR}
                blendedRealCAGR={blendedRealCAGR}
                years={years}
                inflation={inflation}
              />
              <ObservationsPanel observations={observations} />
              <PortfolioBreakdown
                activePortfolio={activePortfolio}
                portfolioResults={portfolioResults}
                allocations={allocations}
                totalInvested={totalInvested}
                totalPostTax={totalPostTax}
              />
            </>
          ) : (
            <div className="portfolio-empty">
              <div className="portfolio-empty-icon">🏗️</div>
              <div className="portfolio-empty-title">Start building your portfolio</div>
              <div className="portfolio-empty-body">
                Enter amounts above for each instrument you want to invest in.
                Results update instantly.
              </div>
              <button className="mode-nudge" onClick={() => handleSetMode('myportfolio')}>
                Already have investments? → My Portfolio
              </button>
            </div>
          )}
        </>
      )}

      {/* ── MY PORTFOLIO MODE ──────────────────────────────────────────────── */}
      {/* Always mounted (never unmounts) so holdings state survives tab switches.
          Hidden via display:none when another tab is active. */}
      <div style={{ display: mode === 'myportfolio' ? 'block' : 'none' }}>
        <MyPortfolioMode
          years={years}               onYearsChange={setYears}
          slabIdx={slabIdx}           onSlabChange={setSlabIdx}
          slabRate={slabRate}
          inflation={inflation}       inflationInput={inflationInput}
          onInflationStep={handleInflationStep}
          onSwitchToBuild={() => handleSetMode('portfolio')}
          onInflationChange={(raw, v) => {
            setInflationInput(raw)
            if (v !== null && v >= TAX_RULES.inflation.min * 100 && v <= TAX_RULES.inflation.max * 100)
              setInflation(v / 100)
          }}
          onInflationBlur={() => setInflationInput((inflation * 100).toFixed(1))}
          onInflationReset={handleInflationReset}
        />
      </div>

      {/* Disclaimer */}
      <div className="disclaimer">
        <strong>Disclaimer:</strong> For financial planning purposes only. Tax rules may
        change. Returns are not guaranteed. Not financial advice — consult a
        SEBI-registered advisor. FY {TAX_RULES.fy} rules. Surcharge excluded (applies
        above ₹50L income). Inflation assumed {(inflation * 100).toFixed(0)}%.
      </div>

      {/* Sticky footer hint */}
      <div className="sticky-hint">
        FY {TAX_RULES.fy} · New Tax Regime · All returns post-tax · {(inflation * 100).toFixed(0)}% inflation adjustment
      </div>

    </div>
  )
}
