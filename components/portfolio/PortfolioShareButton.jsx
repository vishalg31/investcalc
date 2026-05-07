'use client'

import { useState }            from 'react'
import { encodePortfolio }     from '../../lib/portfolioEncoder.js'

/**
 * Encodes the current My Portfolio state into a Base64 URL and copies it to clipboard.
 * Three button states: default → copied (3s) → default, or error on clipboard failure.
 *
 * Props:
 *   holdings  — holding array
 *   addMore   — { lumpsum, monthlyAmount, sipMonths }
 *   slabIdx   — number
 *   years     — number
 *   inflation — number
 */
export default function PortfolioShareButton({ holdings, slabIdx, years, inflation }) {
  const [state, setState] = useState('default') // 'default' | 'copied' | 'error'

  const handleShare = async () => {
    try {
      const encoded = encodePortfolio({ holdings, slabIdx, years, inflation })
      const url = `${window.location.origin}${window.location.pathname}?portfolio=${encoded}`
      await navigator.clipboard.writeText(url)
      setState('copied')
      setTimeout(() => setState('default'), 3000)
    } catch {
      setState('error')
      setTimeout(() => setState('default'), 3000)
    }
  }

  const labels = {
    default: '📋 Share portfolio',
    copied:  '✅ Link copied!',
    error:   '❌ Copy failed — try again',
  }

  return (
    <button
      className={`share-btn ${state !== 'default' ? state : ''}`}
      onClick={handleShare}
    >
      {labels[state]}
    </button>
  )
}
