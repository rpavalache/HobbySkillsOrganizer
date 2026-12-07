import { LEVEL_LABEL, type Level } from '../data/types'

export function LevelBadge({ level }: { level: Level | null }) {
  if (!level) return null
  return <span className={`level-badge level-badge--${level}`}>{LEVEL_LABEL[level]}</span>
}
