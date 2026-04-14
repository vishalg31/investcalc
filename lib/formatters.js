// lib/formatters.js
// Display formatters and shared calculation helpers.
// calcCAGR and adjustForInflation are also used by taxEngine.js — re-exported
// from there so page.jsx and portfolio components have a single import point.

export { calcCAGR, adjustForInflation } from './taxEngine.js'

// ─── Currency formatters ─────────────────────────────────────────────────────

// Lakh (100,000) and crore (10,000,000) boundaries are mathematical definitions
// of the Indian numbering system — not tax rules — so they are acceptable here.
const LAKH  = 100000
const CRORE = 10000000

/**
 * Full Indian-style currency string: ₹12,34,567
 * Handles negative values. Returns "—" for non-finite inputs.
 */
export function formatINR(n) {
  if (!isFinite(n) || isNaN(n)) return '—'
  const abs = Math.abs(Math.round(n))
  const s   = abs.toString()
  let out
  if (s.length > 3) {
    out = ',' + s.slice(-3)
    let rem = s.slice(0, -3)
    while (rem.length > 2) {
      out = ',' + rem.slice(-2) + out
      rem = rem.slice(0, -2)
    }
    out = rem + out
  } else {
    out = s
  }
  return (n < 0 ? '-₹' : '₹') + out
}

/**
 * Compact currency: ₹1.2Cr, ₹4.5L, or falls back to formatINR.
 * Used inside cards and observation bodies where space is limited.
 */
export function fmtShort(n) {
  if (!isFinite(n) || isNaN(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= CRORE) return (n < 0 ? '-' : '') + '₹' + (abs / CRORE).toFixed(2) + 'Cr'
  if (abs >= LAKH)  return (n < 0 ? '-' : '') + '₹' + (abs / LAKH).toFixed(1)  + 'L'
  return formatINR(n)
}

/**
 * Converts a rupee amount to Indian-style words.
 * e.g. 1000 → "One Thousand Rupees", 500000 → "Five Lakh Rupees"
 * Returns "" for zero / non-finite inputs.
 */
export function amountInWords(n) {
  n = Math.floor(Math.abs(n))
  if (!n || !isFinite(n)) return ''

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen',
    'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
  ]
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  const twoDigits   = x => x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : '')
  const threeDigits = x => x < 100 ? twoDigits(x) : ones[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + twoDigits(x % 100) : '')

  const parts = []
  if (n >= 10000000) { parts.push(threeDigits(Math.floor(n / 10000000)) + ' Crore');   n %= 10000000 }
  if (n >= 100000)   { parts.push(twoDigits(Math.floor(n / 100000))     + ' Lakh');    n %= 100000   }
  if (n >= 1000)     { parts.push(twoDigits(Math.floor(n / 1000))       + ' Thousand'); n %= 1000    }
  if (n > 0)         { parts.push(threeDigits(n)) }

  return parts.join(' ') + ' Rupees'
}

/**
 * Percentage string with one decimal place: "11.4%"
 * Returns "—" for non-finite inputs.
 */
export function fmtPct(r) {
  if (!isFinite(r) || isNaN(r)) return '—'
  return (r * 100).toFixed(1) + '%'
}
