import { validControlIndices } from './controlIndices'

describe('validControlIndices', () => {
  it('accepts an ascending list from 0 to the last index', () => {
    expect(validControlIndices([0, 3, 9], 10)).toEqual([0, 3, 9])
    expect(validControlIndices([0, 1], 2)).toEqual([0, 1])
  })

  it.each([
    ['null', null, 10],
    ['not an array', '0,9', 10],
    ['too short', [0], 1],
    ['not starting at 0', [1, 9], 10],
    ['not ending at the last index', [0, 8], 10],
    ['not ascending', [0, 5, 5, 9], 10],
    ['non-integer', [0, 2.5, 9], 10],
    ['non-number', [0, '4', 9], 10],
  ])('rejects %s', (_label, value, count) => {
    expect(validControlIndices(value, count)).toBeNull()
  })
})
