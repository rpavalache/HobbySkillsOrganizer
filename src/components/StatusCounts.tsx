import type { StatusCounts } from '../domain/stats'
import './components.css'

/** Visible as coloured chips; the full sentence stays the accessible text. */
export function StatusCountsLine({ counts }: { counts: StatusCounts }) {
  const text = `${counts.learned} learned · ${counts.learning} learning · ${counts.to_learn} to learn`
  return (
    <p className="status-counts" aria-label={text} title={text}>
      <span className="sr-text">{text}</span>
      <span className="status-counts__item" aria-hidden="true">
        <span className="status-counts__dot status-counts__dot--learned" />
        {counts.learned} learned
      </span>
      <span className="status-counts__item" aria-hidden="true">
        <span className="status-counts__dot status-counts__dot--learning" />
        {counts.learning} learning
      </span>
      <span className="status-counts__item" aria-hidden="true">
        <span className="status-counts__dot status-counts__dot--to_learn" />
        {counts.to_learn} to learn
      </span>
    </p>
  )
}
