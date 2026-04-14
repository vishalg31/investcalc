import { calcFD, calcEquityLike, calcPPF, calcNPS, calcSGB } from './taxEngine.js'
import { TAX_RULES } from './taxRules.config.js'

// ─── Helpers (first-principles, no taxEngine imports) ────────────────────────
const cess       = 1 + TAX_RULES.cess                                 // 1.04
const topRate    = TAX_RULES.newRegimeSlabs[TAX_RULES.newRegimeSlabs.length - 1].rate // 0.30
const withCess   = (tax) => tax * cess

// ─── calcFD ──────────────────────────────────────────────────────────────────
describe('calcFD — post-tax annual compounding', () => {
  // calcFD(principal, years, rate, slabRate, inflationRate)
  const result = calcFD(100000, 10, 0.07, 0.20, 0.06)

  test('result has the expected shape', () => {
    expect(result).toMatchObject({
      principal:    100000,
      taxAtSlab:    0,
      taxAtTop:     expect.any(Number),
      maturityValue: expect.any(Number),
      postTaxAtSlab: expect.any(Number),
      nominalCAGR:   expect.any(Number),
      realCAGR:      expect.any(Number),
    })
  })

  test('taxAtSlab is 0 — tax is deducted from corpus annually, not at exit', () => {
    expect(result.taxAtSlab).toBe(0)
  })

  test('postTaxAtSlab equals maturityValue when taxAtSlab is 0', () => {
    expect(result.postTaxAtSlab).toBe(result.maturityValue)
  })

  test('maturityValue matches first-principles annual compounding', () => {
    // Each year: corpus *= 1 + rate*(1 − slabRate*cess)
    const effectiveMult = 1 + 0.07 * (1 - 0.20 * cess)
    const expected      = 100000 * Math.pow(effectiveMult, 10)
    expect(result.maturityValue).toBeCloseTo(expected, 0)
  })

  test('nominalCAGR equals the effective annual compound rate', () => {
    const effectiveMult = 1 + 0.07 * (1 - 0.20 * cess)
    expect(result.nominalCAGR).toBeCloseTo(effectiveMult - 1, 4)
  })

  test('realCAGR is below nominalCAGR (inflation reduces purchasing power)', () => {
    expect(result.realCAGR).toBeLessThan(result.nominalCAGR)
  })

  test('taxAtTop > 0 — top bracket would pay more total tax', () => {
    expect(result.taxAtTop).toBeGreaterThan(0)
  })
})

// ─── calcEquityLike ──────────────────────────────────────────────────────────
describe('calcEquityLike — LTCG with ₹1.25L annual exemption', () => {
  // calcEquityLike(principal, years, rate, slabRate, inflationRate)
  const result = calcEquityLike(500000, 10, 0.12, 0.20, 0.06)

  const maturity            = 500000 * Math.pow(1.12, 10)
  const gain                = maturity - 500000
  const { exemptionLimit, rate: ltcgRate } = TAX_RULES.ltcg.equity
  const expectedTax         = withCess(Math.max(0, gain - exemptionLimit) * ltcgRate)

  test('result has the expected shape', () => {
    expect(result).toMatchObject({
      principal:     500000,
      maturityValue: expect.any(Number),
      taxAtSlab:     expect.any(Number),
      taxAtTop:      expect.any(Number),
    })
  })

  test('LTCG is a flat rate — taxAtSlab equals taxAtTop regardless of income bracket', () => {
    expect(result.taxAtSlab).toBeCloseTo(result.taxAtTop, 2)
  })

  test('LTCG tax uses the ₹1.25L exemption correctly', () => {
    expect(result.taxAtSlab).toBeCloseTo(expectedTax, 0)
  })

  test('exemption reduces tax vs taxing the full gain', () => {
    const taxWithoutExemption = withCess(gain * ltcgRate)
    expect(result.taxAtSlab).toBeLessThan(taxWithoutExemption)
  })

  test('postTaxAtSlab = maturityValue − taxAtSlab', () => {
    expect(result.postTaxAtSlab).toBeCloseTo(result.maturityValue - result.taxAtSlab, 2)
  })

  test('maturityValue = 500000 * 1.12^10', () => {
    expect(result.maturityValue).toBeCloseTo(maturity, 0)
  })

  test('nominalCAGR is positive and below pre-tax rate (12%)', () => {
    expect(result.nominalCAGR).toBeGreaterThan(0)
    expect(result.nominalCAGR).toBeLessThan(0.12)
  })
})

// ─── calcPPF ─────────────────────────────────────────────────────────────────
describe('calcPPF — EEE, zero tax at every stage', () => {
  // calcPPF(principal, years, inflationRate)
  const result = calcPPF(150000, 15, 0.06)

  // First-principles maturity
  let expectedCorpus = 0
  for (let y = 0; y < 15; y++) expectedCorpus = (expectedCorpus + 150000) * (1 + TAX_RULES.ppf.rate)

  test('taxAtSlab is 0 (EEE — exempt on investment)', () => {
    expect(result.taxAtSlab).toBe(0)
  })

  test('taxAtTop is 0 (EEE — exempt for all brackets)', () => {
    expect(result.taxAtTop).toBe(0)
  })

  test('postTaxAtSlab equals maturityValue (no tax leakage)', () => {
    expect(result.postTaxAtSlab).toBe(result.maturityValue)
  })

  test('postTaxAtTop equals maturityValue', () => {
    expect(result.postTaxAtTop).toBe(result.maturityValue)
  })

  test('maturityValue matches first-principles compound at PPF rate', () => {
    expect(result.maturityValue).toBeCloseTo(expectedCorpus, 0)
  })

  test('totalGains = maturityValue − total invested (150000 × 15)', () => {
    const totalInvested = 150000 * 15
    expect(result.totalGains).toBeCloseTo(result.maturityValue - totalInvested, 0)
  })

  test('nominalCAGR is positive', () => {
    expect(result.nominalCAGR).toBeGreaterThan(0)
  })
})

// ─── calcNPS ─────────────────────────────────────────────────────────────────
describe('calcNPS — 60% tax-free, 40% annuity taxed at slab', () => {
  // calcNPS(principal, years, rate, slabRate, inflationRate)
  const result   = calcNPS(500000, 20, 0.10, 0.20, 0.06)
  const maturity = 500000 * Math.pow(1.10, 20)
  const { annuityPct, taxFreeLumpSumPct } = TAX_RULES.nps

  test('maturityValue = 500000 * 1.10^20', () => {
    expect(result.maturityValue).toBeCloseTo(maturity, 0)
  })

  test('taxAtSlab = cess-inclusive tax on annuityPct (40%) only', () => {
    const expectedTax = withCess(maturity * annuityPct * 0.20)
    expect(result.taxAtSlab).toBeCloseTo(expectedTax, 0)
  })

  test('60% of corpus is tax-free — taxAtSlab << full-corpus tax', () => {
    const fullTax = withCess(maturity * 0.20)
    expect(result.taxAtSlab).toBeCloseTo(fullTax * annuityPct, 0)
    expect(result.taxAtSlab).toBeLessThan(fullTax)
  })

  test('taxAtTop uses top slab rate (30%) on annuity portion', () => {
    const expectedTopTax = withCess(maturity * annuityPct * topRate)
    expect(result.taxAtTop).toBeCloseTo(expectedTopTax, 0)
  })

  test('postTaxAtSlab = maturityValue − taxAtSlab', () => {
    expect(result.postTaxAtSlab).toBeCloseTo(result.maturityValue - result.taxAtSlab, 2)
  })
})

// ─── calcSGB ─────────────────────────────────────────────────────────────────
describe('calcSGB — interest taxed annually, capital gain tax-free at 8 yrs', () => {
  // calcSGB(principal, years, slabRate, inflationRate)
  const result = calcSGB(500000, 8, 0.20, 0.06)

  const { interestRate, priceAppreciationRate, lockInYears } = TAX_RULES.sgb

  // First-principles: compute interest tax and final corpus
  let expectedCorpus  = 500000
  let expectedIntTax  = 0
  for (let y = 0; y < 8; y++) {
    expectedIntTax += withCess(expectedCorpus * interestRate * 0.20)
    expectedCorpus  = expectedCorpus * (1 + priceAppreciationRate)
  }

  test('maturityValue = 500000 compounded at priceAppreciationRate for 8 years', () => {
    const expected = 500000 * Math.pow(1 + priceAppreciationRate, 8)
    expect(result.maturityValue).toBeCloseTo(expected, 0)
  })

  test('capital gain is tax-free at maturity (years >= lockInYears)', () => {
    // If cap gain were taxed: tax would include (corpus - principal) * ltcgRate * cess
    const capGain    = expectedCorpus - 500000
    const capGainTax = withCess(capGain * TAX_RULES.ltcg.gold.rate)
    // taxAtSlab should NOT include capGainTax
    expect(result.taxAtSlab).toBeCloseTo(expectedIntTax, 0)
    expect(result.taxAtSlab).toBeLessThan(expectedIntTax + capGainTax)
  })

  test('taxAtSlab equals sum of annual interest taxes only', () => {
    expect(result.taxAtSlab).toBeCloseTo(expectedIntTax, 0)
  })

  test('taxAtTop > taxAtSlab (top slab pays more interest tax)', () => {
    expect(result.taxAtTop).toBeGreaterThan(result.taxAtSlab)
  })

  test('early exit (5 years < lockInYears): capital gain becomes taxable', () => {
    const earlyResult = calcSGB(500000, 5, 0.20, 0.06)

    let earlyCorpus  = 500000
    let earlyIntTax  = 0
    for (let y = 0; y < 5; y++) {
      earlyIntTax += withCess(earlyCorpus * interestRate * 0.20)
      earlyCorpus  = earlyCorpus * (1 + priceAppreciationRate)
    }
    const earlyCapGainTax = withCess((earlyCorpus - 500000) * TAX_RULES.ltcg.gold.rate)
    const expectedEarlyTax = earlyIntTax + earlyCapGainTax

    expect(earlyResult.taxAtSlab).toBeCloseTo(expectedEarlyTax, 0)
    expect(earlyResult.taxAtSlab).toBeGreaterThan(result.taxAtSlab)
  })
})
