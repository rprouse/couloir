import { wedgePath } from './AspectRose'

describe('wedgePath', () => {
  it('draws a pie slice from the centre', () => {
    expect(wedgePath(-22.5, 22.5, 0, 10)).toBe('M -3.83 -9.24 A 10 10 0 0 1 3.83 -9.24 L 0 0 Z')
  })

  it('draws a ring segment between two radii', () => {
    expect(wedgePath(0, 90, 5, 10)).toBe('M 0.00 -10.00 A 10 10 0 0 1 10.00 0.00 L 5.00 0.00 A 5 5 0 0 0 0.00 -5.00 Z')
  })
})
