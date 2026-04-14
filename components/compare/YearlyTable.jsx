'use client'

import { TAX_RULES } from '../../lib/taxRules.config.js'
import { fmtShort }  from '../../lib/formatters.js'

// Instruments whose tax is deferred to exit — shown as "at exit" in the table
const TAX_AT_EXIT_KEYS = ['equityMF', 'elss', 'stocks', 'gold', 'debtMF', 'nps', 'sgb']

// Max rows to display — keeps the table readable
const MAX_YEARS_DISPLAY = 30

/**
 * Build year-by-year corpus rows for a given instrument.
 * Exported so page.jsx can pre-compute if needed; used internally by YearlyTable.
 */
export function buildYearly(principal, years, rate, slabRate, key) {
  const rows  = []
  let corpus  = principal

  for (let y = 1; y <= Math.min(years, MAX_YEARS_DISPLAY); y++) {
    if (key === 'ppf') {
      // PPF: annual deposit added then compounded at government rate
      corpus = (corpus + principal) * (1 + TAX_RULES.ppf.rate)
      rows.push({ year: y, corpus, tax: 0 })
    } else if (TAX_AT_EXIT_KEYS.includes(key)) {
      // Tax deferred to exit — no annual tax deduction
      corpus = corpus * (1 + rate)
      rows.push({ year: y, corpus, tax: 'at exit' })
    } else {
      // FD / RD: interest taxed at slab rate each year (with cess)
      const int = corpus * rate
      const tax = int * slabRate * (1 + TAX_RULES.cess)
      corpus    = corpus + int - tax
      rows.push({ year: y, corpus, tax })
    }
  }

  return rows
}

/**
 * Accordion year-by-year breakdown table.
 * Rendered inside InstrumentCard when the user expands a card.
 */
export default function YearlyTable({ principal, years, rate, slabRate, instrumentKey }) {
  const rows = buildYearly(principal, years, rate, slabRate, instrumentKey)

  return (
    <div className="yearly-table">
      <table>
        <thead>
          <tr>
            <th>Yr</th>
            <th>Corpus</th>
            <th>Tax this yr</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.year}>
              <td>{r.year}</td>
              <td>{fmtShort(r.corpus)}</td>
              <td>{typeof r.tax === 'number' ? fmtShort(r.tax) : r.tax}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
