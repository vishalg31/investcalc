import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt = 'InvestCore — Where Should Your Money Grow?'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          padding: '80px 96px',
          fontFamily: 'serif',
        }}
      >
        {/* Top accent line */}
        <div
          style={{
            width: 64,
            height: 4,
            background: 'linear-gradient(90deg, #fbbf24, #f59e0b)',
            borderRadius: 2,
            marginBottom: 48,
          }}
        />

        {/* Title */}
        <div
          style={{
            fontSize: 80,
            fontWeight: 700,
            color: '#f8fafc',
            letterSpacing: '-2px',
            lineHeight: 1.1,
            marginBottom: 24,
          }}
        >
          InvestCore
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: 32,
            color: '#94a3b8',
            fontWeight: 400,
            lineHeight: 1.4,
            marginBottom: 64,
          }}
        >
          Where should your{' '}
          <span style={{ color: '#fbbf24', fontStyle: 'italic' }}>money grow?</span>
        </div>

        {/* Description */}
        <div
          style={{
            fontSize: 22,
            color: '#64748b',
            fontWeight: 400,
            lineHeight: 1.5,
            maxWidth: 720,
            marginBottom: 72,
          }}
        >
          Compare every major Indian investment — post-tax, inflation-adjusted.
          FD, PPF, NPS, SGB, Equity MF &amp; more.
        </div>

        {/* URL pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(251, 191, 36, 0.1)',
            border: '1px solid rgba(251, 191, 36, 0.3)',
            borderRadius: 100,
            padding: '10px 24px',
          }}
        >
          <div style={{ fontSize: 20, color: '#fbbf24', fontFamily: 'monospace' }}>
            invest.vishalbuilds.com
          </div>
        </div>
      </div>
    ),
    { ...size }
  )
}
