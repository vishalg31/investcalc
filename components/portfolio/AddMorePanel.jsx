'use client'

import { calcAdditionalLumpsum, calcAdditionalSIP }                    from '../../lib/taxEngine.js'
import { fmtShort, fmtPct }                                            from '../../lib/formatters.js'

/**
 * Right column of HoldingCard: shows lump sum and SIP projections.
 * Hidden entirely (empty state prompt) when neither amount is entered.
 * FD/RD SIP shows a "not applicable" badge instead of numbers.
 *
 * Props:
 *   holding      — { instrument, currentValue, xirr }
 *   addMore      — { lumpsum, monthlyAmount, sipMonths }
 *   years        — number
 *   slabRate     — number
 *   inflationRate — number
 */
export default function AddMorePanel({ holding, addMore, years, slabRate, inflationRate }) {
  const { lumpsum, monthlyAmount, sipMonths } = addMore
  const hasLump = lumpsum > 0
  const hasSIP  = monthlyAmount > 0

  if (!hasLump && !hasSIP) return null

  const lumpResult = hasLump
    ? calcAdditionalLumpsum(holding.instrument, lumpsum, holding.xirr, years, slabRate, inflationRate)
    : null

  const sipResult = hasSIP
    ? calcAdditionalSIP(holding.instrument, monthlyAmount, sipMonths, years, holding.xirr, slabRate, inflationRate)
    : null

  const isSipNA = sipResult?.sipNotAvailable

  return (
    <div className="add-more-cols">

      {/* Lump sum column */}
      {hasLump && lumpResult && (
        <div>
          <div className="add-more-sub-title">+ Lump sum</div>
          <div className="add-more-sub-main">{fmtShort(lumpResult.postTaxAtSlab)}</div>
          <div className="add-more-sub-label">
            {fmtShort(lumpsum)} today → post-tax in {years} yr{years !== 1 ? 's' : ''}
          </div>
          <div className="add-more-sub-stat">Gains: {fmtShort(lumpResult.totalGains)}</div>
          <div className="add-more-sub-stat">Tax: {fmtShort(lumpResult.taxAtSlab)}</div>
          <div className="add-more-sub-stat">
            Real CAGR: <strong>{fmtPct(lumpResult.realCAGR)}</strong>
          </div>
        </div>
      )}

      {/* SIP column */}
      {hasSIP && (
        <div>
          <div className="add-more-sub-title">+ Monthly SIP</div>
          {isSipNA ? (
            <>
              <div className="add-more-sub-main" style={{ fontSize: 14, color: 'var(--text2)' }}>—</div>
              <span className="sip-na-badge">SIP not applicable for this instrument</span>
            </>
          ) : sipResult ? (
            <>
              <div className="add-more-sub-main">{fmtShort(sipResult.postTaxAtSlab)}</div>
              <div className="add-more-sub-label">
                {fmtShort(monthlyAmount)}/mo × {sipMonths} mo → post-tax
              </div>
              <div className="add-more-sub-stat">Gains: {fmtShort(sipResult.totalGains)}</div>
              <div className="add-more-sub-stat">Tax: {fmtShort(sipResult.taxAtSlab)}</div>
              <div className="add-more-sub-stat">
                Real CAGR: <strong>{fmtPct(sipResult.realCAGR)}</strong>
              </div>
              <div className="sip-disclaimer">
                SIP tax assumes all instalments held for the full {years}-year period.
              </div>
            </>
          ) : null}
        </div>
      )}

    </div>
  )
}
