'use client'

/**
 * Renders the array of observation objects produced by generateObservations().
 * Each observation has: { type, icon, title, body }
 * CSS classes obs-item + obs.type drive the colour styling (info / warn / good / bad).
 * Returns null when the observations array is empty or missing.
 *
 * Props:
 *   observations — observation[] from portfolioObservations.generateObservations()
 */
export default function ObservationsPanel({ observations }) {
  if (!observations || observations.length === 0) return null

  return (
    <div className="observations">
      <div className="obs-title">💬 Portfolio observations</div>
      <div className="obs-list">
        {observations.map((obs, i) => (
          <div key={i} className={`obs-item ${obs.type}`}>
            <div className="obs-header">
              <span className="obs-icon">{obs.icon}</span>
              <span className="obs-item-title">{obs.title}</span>
            </div>
            <div className="obs-body">{obs.body}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
