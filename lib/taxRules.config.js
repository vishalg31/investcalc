// lib/taxRules.config.js
// To update any rule after a budget change: edit THIS FILE ONLY.
// Engine and UI import from here. Never hardcode numbers in engine or components.

export const TAX_RULES = {

  /** Financial year this config applies to */
  fy: '2025-26',

  /** Date these rules were last verified against official sources */
  lastVerified: '2026-04-01',

  /** Health & Education Cess rate applied on top of all income tax */
  cess: 0.04,

  /**
   * New Tax Regime income slabs.
   * The bracket dropdown is built dynamically from this array —
   * adding a new slab here is the only change needed.
   */
  newRegimeSlabs: [
    { upTo: 700000,   rate: 0.00, label: 'Up to ₹7L (zero tax via rebate 87A)' },
    { upTo: 1000000,  rate: 0.10, label: '₹7L – ₹10L' },
    { upTo: 1200000,  rate: 0.15, label: '₹10L – ₹12L' },
    { upTo: 1500000,  rate: 0.20, label: '₹12L – ₹15L' },
    { upTo: Infinity, rate: 0.30, label: 'Above ₹15L' },
  ],

  /** Long-term capital gains rules */
  ltcg: {
    /** Equity LTCG — Section 112A */
    equity: {
      /** LTCG tax rate on equity gains above the exemption limit */
      rate: 0.125,
      /** Annual exemption — first ₹1.25L of equity LTCG is tax-free */
      exemptionLimit: 125000,
      /** Minimum holding period (months) to qualify as long-term */
      minHoldingMonths: 12,
    },
    /** Non-equity (gold) LTCG — Section 112, Budget 2024 */
    gold: {
      /** LTCG tax rate on gold gains (same as equity post Budget 2024) */
      rate: 0.125,
      /** Minimum holding period (months) to qualify as long-term for gold */
      minHoldingMonths: 24,
    },
  },

  /** Short-term capital gains rules */
  stcg: {
    /** Equity STCG — Section 111A (raised from 15% in Budget 2024) */
    equity: { rate: 0.20 },
  },

  /**
   * Debt Mutual Fund tax rules.
   * Section 50AA (effective April 2023) removed indexation benefit —
   * all gains now taxed at slab rate regardless of holding period.
   */
  debtMF: {
    /** If true, all gains taxed at slab rate at exit — no LTCG benefit */
    alwaysSlabRate: true,
    /** Date the Section 50AA rule came into effect */
    cutoffDate: '2023-04-01',
  },

  /** Public Provident Fund rules */
  ppf: {
    /** Government-set annual interest rate — update when revised quarterly */
    rate: 0.071,
    /** Mandatory lock-in period in years */
    lockInYears: 15,
    /** Maximum annual deposit allowed under PPF Act */
    annualCap: 150000,
    /** EEE = exempt at investment, exempt on interest, exempt at withdrawal */
    taxTreatment: 'EEE',
  },

  /** Equity Linked Savings Scheme rules */
  elss: {
    /** SEBI-mandated minimum lock-in period */
    lockInYears: 3,
    /** Section 80C deduction limit — applicable under old regime only */
    section80CLimit: 150000,
  },

  /** National Pension System rules */
  nps: {
    /** Portion of corpus that can be withdrawn tax-free at retirement — Section 10(12A) */
    taxFreeLumpSumPct: 0.60,
    /** Portion that must be used to purchase annuity (taxed as income) */
    annuityPct: 0.40,
    /** Additional deduction under Section 80CCD(1B) — old regime only */
    section80CCD1B: 50000,
    /** Employer contribution deduction under 80CCD(2) — raised in Budget 2024 */
    employerDeductionPct: 0.14,
    /** Note on PFRDA 2025 vs IT Act distinction */
    prdaNote: 'PFRDA 2025 allows 80% lump-sum withdrawal but IT Act caps tax-free at 60%',
  },

  /** Sovereign Gold Bond rules */
  sgb: {
    /** Fixed annual interest rate paid on face value (taxed at slab) */
    interestRate: 0.025,
    /** Gold price appreciation rate used in the engine calculation */
    priceAppreciationRate: 0.07,
    /** Lock-in period for tax-free maturity redemption */
    lockInYears: 8,
    /** Capital gain at maturity is tax-free for original subscribers */
    maturityGainTaxFree: true,
    /** Early exit (via exchange) allowed after this many years */
    earlyExitAfterYears: 5,
  },

  /** Fixed Deposit tax rules */
  fd: {
    /** Interest taxed in the year it accrues, not at withdrawal */
    taxFrequency: 'annual',
    /** TDS deducted if annual interest exceeds this threshold */
    tdsTriggerAmount: 40000,
  },

  /** Recurring Deposit tax rules */
  rd: {
    /** Same as FD — interest taxed annually at slab rate */
    taxFrequency: 'annual',
  },

  /** Section 80C limit — old regime deduction */
  section80C: {
    /** Maximum annual deduction allowed under Section 80C */
    limit: 150000,
    /** Not applicable under new tax regime */
    oldRegimeOnly: true,
  },

  /**
   * Surcharge — not included in v1.
   * Applies above ₹50L income; excluded to keep UX simple.
   */
  surcharge: {
    includedInV1: false,
    note: 'Applicable above ₹50L income. Not included in this tool.',
  },

  /** Inflation rate settings for the real return calculation */
  inflation: {
    /** Default inflation rate shown on load */
    default: 0.06,
    /** Minimum allowed value in the inflation input */
    min: 0.03,
    /** Maximum allowed value in the inflation input */
    max: 0.12,
    /** Step size for the inflation input */
    step: 0.005,
  },

  /**
   * Tax harvesting config for compare mode explainer.
   * Must stay in sync with ltcg.equity.exemptionLimit.
   */
  taxHarvest: {
    /** Annual LTCG exemption used in harvest saving calculation */
    annualExemption: 125000,
    /** Instruments where tax harvesting applies */
    applicableInstruments: ['equityMF', 'elss', 'stocks'],
  },
}
