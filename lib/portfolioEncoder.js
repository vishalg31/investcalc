// lib/portfolioEncoder.js
// Encode/decode portfolio state to/from a Base64 URL parameter.
// Unicode-safe: wraps JSON with encodeURIComponent/decodeURIComponent so
// non-ASCII holding names (Hindi, special chars) don't cause btoa to throw.

const CURRENT_VERSION = 2

/**
 * Encode full portfolio state into a Base64 URL-safe string.
 * Per-holding addMore is encoded as `a: { ls, ma, sm }` on each holding.
 */
export function encodePortfolio(state) {
  const payload = {
    v:         CURRENT_VERSION,
    bracket:   state.slabIdx,
    horizon:   state.years,
    inflation: state.inflation,
    holdings:  state.holdings.map(h => {
      const am = h.addMore
      const hasAddMore = am && (am.lumpsum > 0 || am.monthlyAmount > 0)
      return {
        n: h.name,
        i: h.instrument,
        v: h.currentValue,
        x: h.xirr,
        ...(hasAddMore ? { a: { ls: am.lumpsum, ma: am.monthlyAmount, sm: am.sipMonths } } : {}),
      }
    }),
  }
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
}

/**
 * Decode a Base64 string back into portfolio state.
 * Returns { error } if the string is invalid or from an unsupported future version.
 */
export function decodePortfolio(encoded) {
  try {
    const payload = JSON.parse(decodeURIComponent(escape(atob(encoded))))
    if (!payload.v || payload.v > CURRENT_VERSION) {
      return { error: 'Unsupported portfolio version' }
    }
    return {
      slabIdx:   payload.bracket   ?? 3,
      years:     payload.horizon   ?? 10,
      inflation: payload.inflation ?? 0.06,
      holdings: (payload.holdings ?? []).map(h => ({
        name:         h.n ?? '',
        instrument:   h.i ?? 'equityMF',
        currentValue: h.v ?? 0,
        xirr:         h.x ?? 0.12,
        addMore: {
          lumpsum:       h.a?.ls ?? 0,
          monthlyAmount: h.a?.ma ?? 0,
          sipMonths:     h.a?.sm ?? 12,
        },
      })),
    }
  } catch {
    return { error: 'Invalid portfolio link' }
  }
}
