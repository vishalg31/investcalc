import { DM_Serif_Display, Geist } from 'next/font/google'
import { Analytics } from '@vercel/analytics/react'
import './globals.css'

const dmSerifDisplay = DM_Serif_Display({
  subsets:  ['latin'],
  weight:   '400',
  style:    ['normal', 'italic'],
  variable: '--font-dm-serif',
  display:  'swap',
})

const geist = Geist({
  subsets:  ['latin'],
  weight:   ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display:  'swap',
})

export const metadata = {
  title:       'InvestCore — Where Should Your Money Grow?',
  description: 'Compare every major Indian investment instrument side-by-side — post-tax, inflation-adjusted. FY 2024-25 rules.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${dmSerifDisplay.variable} ${geist.variable}`}>
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <a href="https://www.vishalbuilds.com/" className="site-brand">
              Vishal Builds
            </a>
            <nav className="site-nav" aria-label="Site navigation">
              <a href="https://invest.vishalbuilds.com/">Home</a>
              <a href="https://www.vishalbuilds.com/#projects">Products</a>
              <a href="https://about.vishalbuilds.com/">About</a>
            </nav>
          </div>
        </header>

        {children}
        <Analytics />

        <footer className="site-footer">
          <p className="site-footer-credit">Made by Vishal.</p>
          <p>
            <a href="https://vishalbuilds.com" target="_blank" rel="noreferrer">Website</a>
            {' · '}
            <a href="mailto:vgvishal31@gmail.com">Email</a>
          </p>
        </footer>
      </body>
    </html>
  )
}
