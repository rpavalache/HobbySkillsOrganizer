import { filterMoves, groupByCategory } from './filters'
import type { Category, Move } from '../data/types'

function mv(id: string, extra: Partial<Move> = {}): Move {
  return {
    id, hobbyId: 'h', categoryId: null, name: id, level: null, status: 'learning',
    notes: '', videoIds: [], createdAt: 0, updatedAt: 0, ...extra,
  }
}
const cat = (id: string, order: number): Category => ({ id, hobbyId: 'h', name: id, order })

describe('filterMoves', () => {
  const ms = [
    mv('Sweep', { level: 'basic', status: 'learned', notes: 'use hip action' }),
    mv('Kick', { level: 'advanced', status: 'to_learn' }),
    mv('Turn', { status: 'learning' }),
  ]
  it('matches notes case-insensitively', () => {
    expect(filterMoves(ms, { query: 'HIP' }).map((m) => m.id)).toEqual(['Sweep'])
  })
  it('matches name, trimmed', () => {
    expect(filterMoves(ms, { query: '  kic ' }).map((m) => m.id)).toEqual(['Kick'])
  })
  it('filters by level and status', () => {
    expect(filterMoves(ms, { level: 'basic' }).map((m) => m.id)).toEqual(['Sweep'])
    expect(filterMoves(ms, { status: 'to_learn' }).map((m) => m.id)).toEqual(['Kick'])
    expect(filterMoves(ms, { level: 'basic', status: 'to_learn' })).toEqual([])
  })
  it('treats null/empty/whitespace as no filter', () => {
    expect(filterMoves(ms, { level: null, status: null, query: '' })).toHaveLength(3)
    expect(filterMoves(ms, { query: '   ' })).toHaveLength(3)
    expect(filterMoves(ms, {})).toHaveLength(3)
  })
})

describe('groupByCategory', () => {
  it('puts Uncategorized last, skips empty categories, sorts by order and name', () => {
    const cats = [cat('b', 2), cat('a', 1), cat('empty', 3)]
    const ms = [
      mv('z', { categoryId: 'a' }),
      mv('loose'),
      mv('m', { categoryId: 'b' }),
      mv('c', { categoryId: 'a' }),
    ]
    const r = groupByCategory(ms, cats)
    expect(r.map((g) => g.category?.id ?? null)).toEqual(['a', 'b', null])
    expect(r[0].moves.map((m) => m.id)).toEqual(['c', 'z'])
    expect(r[2].moves.map((m) => m.id)).toEqual(['loose'])
  })
  it('omits the Uncategorized group when empty', () => {
    const r = groupByCategory([mv('x', { categoryId: 'a' })], [cat('a', 1)])
    expect(r).toHaveLength(1)
  })
})
