'use client'

import { useState }                                                        from 'react'
import { calcFromCurrentValue, calcAdditionalLumpsum,
         calcAdditionalSIP }                                               from '../../lib/taxEngine.js'
import { fmtShort }                                                        from '../../lib/formatters.js'

const SENSITIVITY_DELTA = 0.04
const HORIZONS = [5, 10, 15]

/**
 * 3 XIRR scenarios × 3 time horizons grid for a single holding.
 * When addMore amounts are entered, each cell shows the combined post-tax
 * value (existing + lump sum + SIP) at that XIRR and horizon.
 * The sensitivity delta applies to all three components simultaneously
 * since they're all in the same instrument.
 *
 * Props:
 *   holding       — { instrument, currentValue, xirr }
 *   addMore       — { lumpsum, monthlyAmount, sipMonths }
 *   slabRate      — number
 *   inflationRate — number
 */
export default function SensitivityTable({ holding, slabRate, inflationRate }) {
  const [expanded, setExpanded] = useState(false)

  const { lumpsum = 0, monthlyAmount = 0, sipMonths = 12 } = holding.addMore ?? {}
  const hasLump = lumpsum > 0
  const hasSIP  = monthlyAmount > 0

  const scenarios = [
    {
      label: `Your XIRR (${(holding.xirr * 100).toFixed(1)}%)`,
      xirr:  holding.xirr,
      cls:   'row-user',
    },
    {
      label: `Optimistic (+${SENSITIVITY_DELTA * 100}%)`,
      xirr:  holding.xirr + SENSITIVITY_DELTA,
      cls:   'row-optimistic',
    },
    {
      label: `Conservative (−${SENSITIVITY_DELTA * 100}%)`,
      xirr:  Math.max(0, holding.xirr - SENSITIVITY_DELTA),
      cls:   'row-conservative',
    },
  ]

  function combinedPostTax(xirr, horizonYears) {
    const existing = calcFromCurrentValue(
      holding.instrument, holding.currentValue, xirr,
      horizonYears, slabRate, inflationRate,
    )
    let total = existing?.postTaxAtSlab ?? 0

    if (hasLump) {
      const r = calcAdditionalLumpsum(
        holding.instrument, lumpsum, xirr, horizonYears, slabRate, inflationRate,
      )
      total += r?.postTaxAtSlab ?? 0
    }

    if (hasSIP) {
      const r = calcAdditionalSIP(
        holding.instrument, monthlyAmount, sipMonths, horizonYears, xirr, slabRate, inflationRate,
      )
      if (!r?.sipNotAvailable) total += r?.postTaxAtSlab ?? 0
    }

    return total
  }

  // Build footnote describing what's included
  const footnoteParts = []
  if (hasLump)              footnoteParts.push(`₹${fmtShort(lumpsum)} lump sum`)
  if (hasSIP)               footnoteParts.push(`₹${fmtShort(monthlyAmount)}/mo × ${sipMonths} mo SIP`)
  const includesNote = footnoteParts.length > 0
    ? ` · includes ${footnoteParts.join(' + ')}`
    : ''

  return (
    <div className="sensitivity-wrap">
      <div className="sensitivity-toggle" onClick={() => setExpanded(e => !e)}>
        <span>{expanded ? '▲' : '▼'}</span>
        <span>{expanded ? 'Hide' : 'Show'} sensitivity analysis</span>
      </div>

      {expanded && (
        <>
          <div className="sensitivity-table">
            <table>
              <thead>
                <tr>
                  <th>Scenario</th>
                  {HORIZONS.map(h => <th key={h}>{h} years</th>)}
                </tr>
              </thead>
              <tbody>
                {scenarios.map(({ label, xirr, cls }) => (
                  <tr key={label} className={cls}>
                    <td>{label}</td>
                    {HORIZONS.map(h => (
                      <td key={h}>{fmtShort(combinedPostTax(xirr, h))}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sensitivity-footer">
            All values post-tax · your bracket · {(inflationRate * 100).toFixed(0)}% inflation{includesNote}
          </div>
        </>
      )}
    </div>
  )
}
