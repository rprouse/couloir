import { __mocks__ } from '../test/mocks/maplibre-gl'
import { addMissingImageHandler } from './missingImages'

describe('addMissingImageHandler', () => {
  it('offers each missing id to every handler through one resolver', () => {
    const map = new __mocks__.MockMap()
    const a = vi.fn()
    const b = vi.fn()
    addMissingImageHandler(map as never, a)
    addMissingImageHandler(map as never, b)
    expect(map.setMissingStyleImageResolver).toHaveBeenCalledTimes(1)
    void map.resolveMissingImage('wp:cabin:22C55E')
    expect(a).toHaveBeenCalledWith('wp:cabin:22C55E')
    expect(b).toHaveBeenCalledWith('wp:cabin:22C55E')
  })

  it('removes a handler, and the resolver with the last one', () => {
    const map = new __mocks__.MockMap()
    const a = vi.fn()
    const b = vi.fn()
    const removeA = addMissingImageHandler(map as never, a)
    const removeB = addMissingImageHandler(map as never, b)
    removeA()
    void map.resolveMissingImage('x')
    expect(a).not.toHaveBeenCalled()
    expect(b).toHaveBeenCalledWith('x')
    removeB()
    expect(map.missingImageResolver).toBeNull()
    removeB() // a second call is harmless
  })

  it('installs a fresh resolver after the last handler went away', () => {
    const map = new __mocks__.MockMap()
    addMissingImageHandler(map as never, vi.fn())()
    const c = vi.fn()
    addMissingImageHandler(map as never, c)
    void map.resolveMissingImage('y')
    expect(c).toHaveBeenCalledWith('y')
  })
})
