// lib/taxBreakdown.js
// Builds step-by-step tax calculation breakdown arrays for any instrument.
// Shared between Compare All (InstrumentCard) and My Portfolio (HoldingCard).

import { TAX_RULES } from './taxRules.config.js'
import { fmtShort }  from './formatters.js'

/**
 * Returns { steps, bracketNote } for the given instrument.
 * steps: array of { label, value, note?, highlight?, final? }
 * bracketNote: plain-English note about how the user's bracket applies.
 *
 * @param {string} key           - instrument key e.g. 'equityMF'
 * @param {number} principal     - invested / current value
 * @param {number} years         - projection horizon
 * @param {number} rate          - annual return rate (decimal)
 * @param {number} slabRate      - user's income tax slab rate (decimal)
 * @param {object} result        - result object from taxEngine (postTaxAtSlab etc.)
 */
export function buildBreakdown(key, principal, years, rate, slabRate, result) {
  const { cess, ltcg, stcg, ppf: ppfRules, nps: npsRules, sgb: sgbRules } = TAX_RULES
  const pct = Math.round(slabRate * 100)

  if (['equityMF', 'elss', 'stocks'].includes(key)) {
    const maturity   = principal * Math.pow(1 + rate, years)
    const gain       = maturity - principal
    const isLT       = years * 12 > ltcg.equity.minHoldingMonths
    const steps = [
      { label: 'Principal',                                                            value: fmtShort(principal) },
      { label: `Growth at ${(rate * 100).toFixed(1)}% for ${years} yr${years > 1 ? 's' : ''}`, value: fmtShort(maturity) },
      { label: 'Total gains',                                                          value: fmtShort(gain) },
    ]
    if (isLT) {
      const taxableGain = Math.max(0, gain - ltcg.equity.exemptionLimit)
      const baseTax     = taxableGain * ltcg.equity.rate
      const cessAmt     = baseTax * cess
      steps.push(
        { label: 'LTCG exemption (Section 112A)',   value: `−${fmtShort(ltcg.equity.exemptionLimit)}`, note: 'First ₹1.25L of gains tax-free every year' },
        { label: 'Taxable gains',                   value: fmtShort(taxableGain) },
        { label: 'LTCG tax at 12.5%',               value: fmtShort(baseTax),     note: 'Flat rate — your bracket has no effect' },
        { label: 'Health & Education cess at 4%',   value: fmtShort(cessAmt) },
        { label: 'Total tax',                        value: fmtShort(baseTax + cessAmt), highlight: true },
      )
    } else {
      const baseTax = gain * stcg.equity.rate
      const cessAmt = baseTax * cess
      steps.push(
        { label: 'STCG tax at 20% (Section 111A)',  value: fmtShort(baseTax),     note: 'Held < 1 year — flat rate, bracket has no effect' },
        { label: 'Health & Education cess at 4%',   value: fmtShort(cessAmt) },
        { label: 'Total tax',                        value: fmtShort(baseTax + cessAmt), highlight: true },
      )
    }
    steps.push({ label: 'Post-tax value', value: fmtShort(result.postTaxAtSlab), final: true })
    return {
      steps,
      bracketNote: `Your ${pct}% income bracket has no effect — equity is taxed at flat rates`,
    }
  }

  if (['fd', 'rd'].includes(key)) {
    const preGross = principal * Math.pow(1 + rate, years)
    return {
      steps: [
        { label: 'Principal',                                      value: fmtShort(principal) },
        { label: `Pre-tax maturity at ${(rate * 100).toFixed(1)}%`, value: fmtShort(preGross) },
        { label: `Interest taxed annually at ${pct}% + 4% cess`,  value: '', note: 'Tax reduces compounding base each year — see year-by-year table' },
        { label: 'Post-tax value',                                 value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to every rupee of interest earned`,
    }
  }

  if (key === 'ppf') {
    const annualAmt = Math.min(principal, ppfRules.annualCap)
    return {
      steps: [
        { label: 'Annual deposit',                               value: fmtShort(annualAmt), note: principal > ppfRules.annualCap ? 'Capped at ₹1.5L/yr limit' : undefined },
        { label: `Government rate ${(ppfRules.rate * 100).toFixed(1)}% compounded`, value: '' },
        { label: 'Tax on contributions',                         value: 'Exempt (Section 80C under old regime)' },
        { label: 'Tax on interest',                              value: 'Exempt' },
        { label: 'Tax on withdrawal',                            value: 'Exempt' },
        { label: 'Post-tax value',                               value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: 'Bracket irrelevant — PPF is EEE: exempt at every stage',
    }
  }

  if (key === 'nps') {
    const maturity    = result.maturityValue
    const taxFreePart = maturity * (1 - npsRules.annuityPct)
    const annuityPart = maturity * npsRules.annuityPct
    const baseTax     = annuityPart * slabRate
    const cessAmt     = baseTax * cess
    return {
      steps: [
        { label: 'Maturity corpus',              value: fmtShort(maturity) },
        { label: '60% lump sum — tax-free',      value: fmtShort(taxFreePart), note: 'Section 10(12A)' },
        { label: '40% must buy annuity',         value: fmtShort(annuityPart), note: 'Annuity income taxed as salary' },
        { label: `Tax at your ${pct}% bracket`, value: fmtShort(baseTax) },
        { label: 'Health & Education cess at 4%', value: fmtShort(cessAmt) },
        { label: 'Total tax',                    value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',               value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies only to the 40% annuity portion`,
    }
  }

  if (key === 'sgb') {
    const annualInterest = principal * sgbRules.interestRate
    const totalInterest  = annualInterest * years
    const intBaseTax     = totalInterest * slabRate
    const intCess        = intBaseTax * cess
    const goldCorpus     = principal * Math.pow(1 + sgbRules.priceAppreciationRate, years)
    const capGainTaxFree = years >= sgbRules.lockInYears
    const capGainTax     = capGainTaxFree ? 0 : (goldCorpus - principal) * ltcg.gold.rate * (1 + cess)
    return {
      steps: [
        { label: 'Principal',                                         value: fmtShort(principal) },
        { label: `Gold corpus at 7% appreciation × ${years} yrs`,    value: fmtShort(goldCorpus) },
        { label: `2.5% interest on face value × ${years} yrs`,       value: fmtShort(totalInterest), note: 'Paid annually — not compounded into corpus' },
        { label: `Interest tax at ${pct}% + 4% cess`,                value: `−${fmtShort(intBaseTax + intCess)}` },
        { label: 'Capital gain tax',                                  value: capGainTaxFree ? 'Nil — held ≥ 8 years' : `−${fmtShort(capGainTax)}`, note: capGainTaxFree ? 'Tax-free at maturity for original subscribers' : 'LTCG 12.5% + cess' },
        { label: 'Post-tax value',                                    value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to the 2.5% annual interest only`,
    }
  }

  if (key === 'gold') {
    const maturity = principal * Math.pow(1 + rate, years)
    const gain     = maturity - principal
    const isLT     = years * 12 > ltcg.gold.minHoldingMonths
    const baseTax  = isLT ? gain * ltcg.gold.rate : gain * slabRate
    const cessAmt  = baseTax * cess
    return {
      steps: [
        { label: 'Principal',                                           value: fmtShort(principal) },
        { label: `Growth at ${(rate * 100).toFixed(1)}% × ${years} yr${years > 1 ? 's' : ''}`, value: fmtShort(maturity) },
        { label: 'Total gains',                                         value: fmtShort(gain) },
        { label: isLT ? 'LTCG tax at 12.5%' : `STCG at your ${pct}%`, value: fmtShort(baseTax), note: isLT ? 'Held ≥ 2 years — flat rate' : 'Held < 2 years — bracket applies' },
        { label: 'Health & Education cess at 4%',                       value: fmtShort(cessAmt) },
        { label: 'Total tax',                                           value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',                                      value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: isLT
        ? 'LTCG 12.5% flat — bracket has no effect (held ≥ 2 years)'
        : `Your ${pct}% bracket applies — held under 2 years`,
    }
  }

  if (key === 'debtMF') {
    const maturity = principal * Math.pow(1 + rate, years)
    const gain     = maturity - principal
    const baseTax  = gain * slabRate
    const cessAmt  = baseTax * cess
    return {
      steps: [
        { label: 'Principal',                                           value: fmtShort(principal) },
        { label: `Growth at ${(rate * 100).toFixed(1)}% × ${years} yr${years > 1 ? 's' : ''}`, value: fmtShort(maturity) },
        { label: 'Total gains',                                         value: fmtShort(gain) },
        { label: `Tax at your ${pct}% bracket`,                         value: fmtShort(baseTax), note: 'Section 50AA — no LTCG benefit regardless of holding' },
        { label: 'Health & Education cess at 4%',                       value: fmtShort(cessAmt) },
        { label: 'Total tax',                                           value: fmtShort(baseTax + cessAmt), highlight: true },
        { label: 'Post-tax value',                                      value: fmtShort(result.postTaxAtSlab), final: true },
      ],
      bracketNote: `Your ${pct}% bracket applies to all gains — Section 50AA removed LTCG benefit`,
    }
  }

  return { steps: [], bracketNote: '' }
}
