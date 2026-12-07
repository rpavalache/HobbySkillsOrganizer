import { planParts } from './parts'

describe('planParts', () => {
  it('splits greedily under the limit', () => {
    expect(
      planParts(
        [
          { id: 'a', sizeBytes: 300 },
          { id: 'b', sizeBytes: 150 },
          { id: 'c', sizeBytes: 100 },
          { id: 'd', sizeBytes: 600 },
        ],
        500,
      ),
    ).toEqual([['a', 'b'], ['c'], ['d']])
  })
  it('no videos still gives one part', () => {
    expect(planParts([], 500)).toEqual([[]])
  })
  it('an oversized first video gets its own part without an empty part before it', () => {
    expect(planParts([{ id: 'a', sizeBytes: 900 }, { id: 'b', sizeBytes: 10 }], 500)).toEqual([
      ['a'],
      ['b'],
    ])
  })
})
