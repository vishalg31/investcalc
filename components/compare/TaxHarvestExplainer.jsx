'use client'

import { TAX_RULES } from '../../lib/taxRules.config.js'
import { fmtShort }  from '../../lib/formatters.js'

// Only render the section when the potential saving clears this threshold —
// below this amount the harvest benefit is too small to be actionable
const HARVEST_DISPLAY_THRESHOLD = 5000

/**
 * Tax harvest callout shown below the instrument cards in Compare mode.
 * Renders only when harvestSaving > HARVEST_DISPLAY_THRESHOLD.
 *
 * Props:
 *   harvestSaving — pre-computed total LTCG tax saving via annual harvesting
 */
export default function TaxHarvestExplainer({ harvestSaving }) {
  if (harvestSaving <= HARVEST_DISPLAY_THRESHOLD) return null

  return (
    <div className="harvest-section">
      <div className="harvest-title">💡 Tax Harvest Opportunity</div>
      <div className="harvest-amount">{fmtShort(harvestSaving)}</div>
      <div className="harvest-body">
        You could save this much in LTCG tax by selling{' '}
        {fmtShort(TAX_RULES.ltcg.equity.exemptionLimit)} of equity gains each March and
        immediately reinvesting. The {fmtShort(TAX_RULES.ltcg.equity.exemptionLimit)} exemption
        resets every April — most investors leave it unused.
        <br />
        <br />
        <em>Requires annual sell-and-rebuy. Brokerage costs apply. Consult a tax advisor.</em>
      </div>
    </div>
  )
}
