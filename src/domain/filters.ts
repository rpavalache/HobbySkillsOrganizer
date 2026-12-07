import type { Category, Level, Move, Status } from '../data/types'

export interface MoveFilter {
  level?: Level | null
  status?: Status | null
  query?: string
}

export function filterMoves(moves: Move[], f: MoveFilter): Move[] {
  const q = (f.query ?? '').trim().toLowerCase()
  return moves.filter((m) => {
    if (f.level && m.level !== f.level) return false
    if (f.status && m.status !== f.status) return false
    if (q && !m.name.toLowerCase().includes(q) && !m.notes.toLowerCase().includes(q)) return false
    return true
  })
}

export function groupByCategory(
  moves: Move[],
  categories: Category[],
): { category: Category | null; moves: Move[] }[] {
  const byName = (a: Move, b: Move) => a.name.localeCompare(b.name)
  const groups: { category: Category | null; moves: Move[] }[] = []
  const known = new Set(categories.map((c) => c.id))
  for (const category of [...categories].sort((a, b) => a.order - b.order)) {
    const inCat = moves.filter((m) => m.categoryId === category.id).sort(byName)
    if (inCat.length) groups.push({ category, moves: inCat })
  }
  const rest = moves.filter((m) => m.categoryId === null || !known.has(m.categoryId)).sort(byName)
  if (rest.length) groups.push({ category: null, moves: rest })
  return groups
}
