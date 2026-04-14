// lib/instruments.config.js
// All instrument metadata, defaults, lock-ins, and labels.
// Where values are governed by tax rules, they import from taxRules.config.js
// so a single config edit propagates everywhere.

import { TAX_RULES } from './taxRules.config.js'

export const INSTRUMENTS = {

  equityMF: {
    key: 'equityMF',
    label: 'Equity Mutual Fund',
    emoji: '📈',
    defaultRate: 0.12,
    rateEditable: true,
    lockInYears: 0,
    taxCategory: 'LTCG 12.5% / STCG 20%',
    badgeColor: '#2d6a4f',
    explanation: 'Tax only when you sell. First ₹1.25L profit every year is tax-free. Above that, just 12.5%. Hold under 1 year and STCG at 20% applies.',
    technicalNote: `Section 112A. ₹${(TAX_RULES.ltcg.equity.exemptionLimit / 100000).toFixed(2)}L annual exemption. STCG ${TAX_RULES.stcg.equity.rate * 100}% under Section 111A.`,
  },

  elss: {
    key: 'elss',
    label: 'ELSS',
    emoji: '🔒',
    defaultRate: 0.12,
    rateEditable: true,
    lockInYears: TAX_RULES.elss.lockInYears,
    taxCategory: 'LTCG 12.5% / STCG 20%',
    badgeColor: '#2d6a4f',
    explanation: 'Same tax as equity funds. 3-year lock-in. Saves tax on investment under old regime (Section 80C).',
    technicalNote: `Section 112A for gains. Section 80C deduction old regime only. ${TAX_RULES.elss.lockInYears}-year lock-in.`,
    entryBenefit: { section: '80C', maxAmount: TAX_RULES.section80C.limit, oldRegimeOnly: true },
  },

  stocks: {
    key: 'stocks',
    label: 'Direct Stocks',
    emoji: '📊',
    defaultRate: 0.13,
    rateEditable: true,
    lockInYears: 0,
    taxCategory: 'LTCG 12.5% / STCG 20%',
    badgeColor: '#2d6a4f',
    explanation: 'Same tax as equity funds. Higher potential return, higher individual risk.',
  },

  ppf: {
    key: 'ppf',
    label: 'PPF',
    emoji: '🏛️',
    defaultRate: TAX_RULES.ppf.rate,        // always in sync with government-set rate
    rateEditable: false,
    lockInYears: TAX_RULES.ppf.lockInYears,
    annualCap: TAX_RULES.ppf.annualCap,
    taxCategory: 'Tax-Free (EEE)',
    badgeColor: '#1b4332',
    explanation: 'Zero tax at every stage — on investment, interest, and withdrawal. 15-year lock-in.',
    entryBenefit: { section: '80C', maxAmount: TAX_RULES.section80C.limit, oldRegimeOnly: true },
  },

  nps: {
    key: 'nps',
    label: 'NPS',
    emoji: '🎯',
    defaultRate: 0.10,
    rateEditable: true,
    lockInYears: 999,                       // sentinel value meaning "till age 60"
    lockInLabel: 'Till age 60',
    taxCategory: '60% Tax-Free',
    badgeColor: '#744210',
    explanation: 'Locked till age 60. At retirement: 60% tax-free, 40% becomes monthly pension (taxed).',
    entryBenefit: { section: '80CCD(1B)', maxAmount: TAX_RULES.nps.section80CCD1B, oldRegimeOnly: true },
  },

  sgb: {
    key: 'sgb',
    label: 'Sovereign Gold Bond',
    emoji: '📜',
    defaultRate: 0.095,                     // total: ~7% price + 2.5% interest
    rateEditable: false,
    lockInYears: TAX_RULES.sgb.lockInYears,
    taxCategory: 'Gain Tax-Free at 8 yrs',
    badgeColor: '#1b4332',
    explanation: '2.5% annual interest (taxed). All gold price gain at 8-year maturity: completely tax-free.',
    availability: 'No new tranches issued since Feb 2024.',
  },

  gold: {
    key: 'gold',
    label: 'Gold ETF',
    emoji: '🥇',
    defaultRate: 0.08,
    rateEditable: true,
    lockInYears: 0,
    ltcgAfterMonths: TAX_RULES.ltcg.gold.minHoldingMonths,
    taxCategory: 'LTCG 12.5% after 2 yrs',
    badgeColor: '#744210',
    explanation: 'After 2 years: 12.5% on gains. Within 2 years: taxed at your slab rate.',
  },

  fd: {
    key: 'fd',
    label: 'Fixed Deposit',
    emoji: '🏦',
    defaultRate: 0.07,
    rateEditable: true,
    lockInYears: 0,
    taxCategory: 'Slab Rate',
    badgeColor: '#7c3d12',
    explanation: 'Interest taxed every year at your slab rate. Tax reduces your compounding base annually.',
  },

  rd: {
    key: 'rd',
    label: 'Recurring Deposit',
    emoji: '📅',
    defaultRate: 0.068,
    rateEditable: true,
    lockInYears: 0,
    taxCategory: 'Slab Rate',
    badgeColor: '#7c3d12',
    explanation: 'Monthly savings, fixed interest. Same tax as FD — slab rate deducted every year.',
  },

  debtMF: {
    key: 'debtMF',
    label: 'Debt Mutual Fund',
    emoji: '⚖️',
    defaultRate: 0.075,
    rateEditable: true,
    lockInYears: 0,
    taxCategory: 'Slab Rate at Exit',
    badgeColor: '#7c3d12',
    explanation: 'Tax advantage removed in 2023. All gains taxed at slab rate — but only when you sell.',
  },

}

export const INSTRUMENT_ORDER = [
  'equityMF', 'elss', 'stocks', 'ppf', 'nps', 'sgb', 'gold', 'fd', 'rd', 'debtMF',
]
