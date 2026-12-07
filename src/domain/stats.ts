import { STATUSES } from '../data/types'
import type { LearningPath, Move, Status } from '../data/types'

export type StatusCounts = Record<Status, number>

function emptyCounts(): StatusCounts {
  return Object.fromEntries(STATUSES.map((s) => [s, 0])) as StatusCounts
}

export function countByStatus(moves: Move[]): StatusCounts {
  const counts = emptyCounts()
  for (const m of moves) counts[m.status]++
  return counts
}

export function countsBy(
  moves: Move[],
  key: 'categoryId' | 'level',
): Map<string | null, StatusCounts> {
  const result = new Map<string | null, StatusCounts>()
  for (const m of moves) {
    const k = m[key]
    let counts = result.get(k)
    if (!counts) {
      counts = emptyCounts()
      result.set(k, counts)
    }
    counts[m.status]++
  }
  return result
}

export function pathProgress(
  path: LearningPath,
  movesById: Map<string, Move>,
): { learned: number; total: number; nextIndex: number | null } {
  let learned = 0
  let total = 0
  let nextIndex: number | null = null
  path.steps.forEach((id, i) => {
    const move = movesById.get(id)
    if (!move) return
    total++
    if (move.status === 'learned') learned++
    else if (nextIndex === null) nextIndex = i
  })
  return { learned, total, nextIndex }
}

export function continueList(
  paths: LearningPath[],
  movesById: Map<string, Move>,
  limit = 3,
): { path: LearningPath; next: Move }[] {
  const items: { path: LearningPath; next: Move }[] = []
  for (const path of paths) {
    const { nextIndex } = pathProgress(path, movesById)
    if (nextIndex === null) continue
    items.push({ path, next: movesById.get(path.steps[nextIndex])! })
  }
  items.sort((a, b) => b.path.updatedAt - a.path.updatedAt)
  return items.slice(0, limit)
}
