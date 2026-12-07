import type { StatusCounts } from '../domain/stats'

export function StatusCountsLine({ counts }: { counts: StatusCounts }) {
  return <p className="muted">{`${counts.learned} learned · ${counts.learning} learning · ${counts.to_learn} to learn`}</p>
}
