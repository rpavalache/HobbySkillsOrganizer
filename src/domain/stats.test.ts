import { countByStatus, countsBy, pathProgress, continueList } from './stats'
import type { LearningPath, Move, Status } from '../data/types'

function mv(id: string, status: Status, extra: Partial<Move> = {}): Move {
  return {
    id, hobbyId: 'h', categoryId: null, name: id, level: null, status,
    notes: '', videoIds: [], createdAt: 0, updatedAt: 0, ...extra,
  }
}
function path(steps: string[], extra: Partial<LearningPath> = {}): LearningPath {
  return { id: 'p', hobbyId: 'h', name: 'p', description: '', steps, createdAt: 0, updatedAt: 0, ...extra }
}
const byId = (ms: Move[]) => new Map(ms.map((m) => [m.id, m]))

describe('stats', () => {
  it('countByStatus includes all keys with zeros', () => {
    expect(countByStatus([])).toEqual({ to_learn: 0, learning: 0, learned: 0 })
    expect(countByStatus([mv('a', 'learned'), mv('b', 'learned'), mv('c', 'learning')])).toEqual({
      to_learn: 0, learning: 1, learned: 2,
    })
  })

  it('countsBy groups by categoryId', () => {
    const r = countsBy(
      [mv('a', 'learned', { categoryId: 'c1' }), mv('b', 'to_learn', { categoryId: 'c1' }), mv('c', 'learning')],
      'categoryId',
    )
    expect(r.get('c1')).toEqual({ to_learn: 1, learning: 0, learned: 1 })
    expect(r.get(null)).toEqual({ to_learn: 0, learning: 1, learned: 0 })
    expect(r.size).toBe(2)
  })

  it('countsBy groups by level including null', () => {
    const r = countsBy(
      [mv('a', 'learned', { level: 'basic' }), mv('b', 'learning', { level: 'basic' }), mv('c', 'to_learn')],
      'level',
    )
    expect(r.get('basic')).toEqual({ to_learn: 0, learning: 1, learned: 1 })
    expect(r.get(null)).toEqual({ to_learn: 1, learning: 0, learned: 0 })
    expect(r.has('advanced')).toBe(false)
  })

  it('pathProgress finds the first unlearned step', () => {
    const ms = [mv('a', 'learned'), mv('b', 'learning'), mv('c', 'to_learn')]
    expect(pathProgress(path(['a', 'b', 'c']), byId(ms))).toEqual({ learned: 1, total: 3, nextIndex: 1 })
    expect(pathProgress(path(['a']), byId(ms))).toEqual({ learned: 1, total: 1, nextIndex: null })
  })

  it('pathProgress ignores steps whose move is missing', () => {
    const ms = [mv('a', 'learned'), mv('c', 'to_learn')]
    expect(pathProgress(path(['a', 'gone', 'c']), byId(ms))).toEqual({ learned: 1, total: 2, nextIndex: 2 })
    expect(pathProgress(path([]), byId(ms))).toEqual({ learned: 0, total: 0, nextIndex: null })
  })

  it('continueList keeps 3 most recent paths with a next step', () => {
    const ms = [mv('a', 'learned'), mv('b', 'learning')]
    const m = byId(ms)
    const paths = [
      path(['b'], { id: 'p1', updatedAt: 10 }),
      path(['b'], { id: 'p2', updatedAt: 50 }),
      path(['a'], { id: 'done', updatedAt: 99 }),
      path(['b'], { id: 'p4', updatedAt: 30 }),
      path(['b'], { id: 'p5', updatedAt: 40 }),
    ]
    const r = continueList(paths, m)
    expect(r.map((x) => x.path.id)).toEqual(['p2', 'p5', 'p4'])
    expect(r[0].next.id).toBe('b')
    expect(continueList(paths, m, 1)).toHaveLength(1)
  })

  it('continueList keeps input order on ties', () => {
    const m = byId([mv('b', 'learning')])
    const paths = [path(['b'], { id: 'x', updatedAt: 5 }), path(['b'], { id: 'y', updatedAt: 5 })]
    expect(continueList(paths, m).map((r) => r.path.id)).toEqual(['x', 'y'])
  })
})
