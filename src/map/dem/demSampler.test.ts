import { bilinear, createDemSampler, tileCoords, type LngLat } from './demSampler'
import type { TileCodec } from '../slope/overlayProtocol'

const TEMPLATE = 'https://dem.test/{z}/{x}/{y}.webp'
const Z = 2
const SIZE = 4

// Point at fractional tile coordinates (inverse Web Mercator).
function lngLatAt(tx: number, ty: number, z = Z): LngLat {
  const n = 2 ** z
  const lng = (tx / n) * 360 - 180
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) * 180) / Math.PI
  return [lng, lat]
}

// Point at the centre of pixel (px, py) of tile (x, y).
function pixelCentre(x: number, y: number, px: number, py: number): LngLat {
  return lngLatAt(x + (px + 0.5) / SIZE, y + (py + 0.5) / SIZE)
}

function encode(elevation: number): [number, number, number] {
  const v = Math.round((elevation + 10000) * 10)
  return [Math.floor(v / 65536), Math.floor(v / 256) % 256, v % 256]
}

// Each tile's pixels encode 1000·x + 100·px + 10·py (+ tile y·10000), so a
// sample identifies its tile and pixel position.
function fakeCodec(): TileCodec {
  return {
    decode: vi.fn(async (blob: Blob) => {
      const [x, y] = (await blob.text()).split('/').map(Number)
      const rgba = new Uint8ClampedArray(SIZE * SIZE * 4)
      for (let py = 0; py < SIZE; py++) {
        for (let px = 0; px < SIZE; px++) {
          const [r, g, b] = encode(y * 10000 + x * 1000 + px * 100 + py * 10)
          const o = (py * SIZE + px) * 4
          rgba.set([r, g, b, 255], o)
        }
      }
      return { rgba, width: SIZE, height: SIZE }
    }),
    encodePng: vi.fn(),
  }
}

function fakeFetch(statusFor: (x: number, y: number) => number = () => 200) {
  return vi.fn(async (url: string) => {
    if (url.includes('tiles.json')) {
      return { ok: true, status: 200, json: async () => ({ tiles: [TEMPLATE] }) } as unknown as Response
    }
    const m = /\/(\d+)\/(\d+)\/(\d+)\.webp$/.exec(url)!
    const [x, y] = [Number(m[2]), Number(m[3])]
    const status = statusFor(x, y)
    return {
      ok: status >= 200 && status < 300,
      status,
      blob: async () => new Blob([`${x}/${y}`]),
    } as unknown as Response
  })
}

function sampler(fetchFn = fakeFetch(), opts: { cacheSize?: number; key?: string | null } = {}) {
  return createDemSampler({
    fetchFn: fetchFn as unknown as typeof fetch,
    codec: fakeCodec(),
    getKey: () => (opts.key === undefined ? 'k' : opts.key),
    zoom: Z,
    cacheSize: opts.cacheSize,
  })
}

const tileFetches = (fetchFn: ReturnType<typeof fakeFetch>) =>
  fetchFn.mock.calls.filter(([u]) => !u.includes('tiles.json')).map(([u]) => u)

describe('tileCoords', () => {
  it('maps lng/lat to fractional tile coordinates', () => {
    expect(tileCoords(0, 0, 1)).toEqual({ tx: 1, ty: 1 })
    expect(tileCoords(-180, 0, 2).tx).toBe(0)
    const { tx, ty } = tileCoords(...lngLatAt(2.25, 1.75), 2)
    expect(tx).toBeCloseTo(2.25, 9)
    expect(ty).toBeCloseTo(1.75, 9)
  })
})

describe('bilinear', () => {
  const grid = { elevations: Float32Array.from([0, 10, 20, 30]), width: 2, height: 2 }
  it('returns pixel values at pixel centres and blends between them', () => {
    expect(bilinear(grid, 0.25, 0.25)).toBe(0)
    expect(bilinear(grid, 0.75, 0.75)).toBe(30)
    expect(bilinear(grid, 0.5, 0.25)).toBe(5)
    expect(bilinear(grid, 0.5, 0.5)).toBe(15)
  })
  it('clamps outside the outer pixel centres', () => {
    expect(bilinear(grid, 0, 0)).toBe(0)
    expect(bilinear(grid, 1, 1)).toBe(30)
  })
})

describe('createDemSampler', () => {
  it('reads the pixel under each point from the right tile', async () => {
    const s = sampler()
    const [a, b] = await s.sample([pixelCentre(1, 2, 1, 2), pixelCentre(3, 0, 0, 3)])
    expect(a).toBeCloseTo(2 * 10000 + 1000 + 100 + 20, 0)
    expect(b).toBeCloseTo(3000 + 30, 0)
  })

  it('interpolates between pixel centres', async () => {
    const s = sampler()
    // Halfway between pixel (1,1) and (2,1) of tile (0,0): 150 + 10.
    const [e] = await s.sample([lngLatAt(2 / SIZE, 1.5 / SIZE)])
    expect(e).toBeCloseTo(160, 0)
  })

  it('fetches each tile once, within a call and across calls', async () => {
    const fetchFn = fakeFetch()
    const s = sampler(fetchFn)
    await s.sample([pixelCentre(1, 1, 0, 0), pixelCentre(1, 1, 3, 3), pixelCentre(2, 1, 0, 0)])
    await s.sample([pixelCentre(1, 1, 2, 2)])
    expect(tileFetches(fetchFn)).toEqual([
      'https://dem.test/2/1/1.webp',
      'https://dem.test/2/2/1.webp',
    ])
  })

  it('evicts the least recently used tile beyond the cache size', async () => {
    const fetchFn = fakeFetch()
    const s = sampler(fetchFn, { cacheSize: 2 })
    await s.sample([pixelCentre(0, 0, 0, 0)])
    await s.sample([pixelCentre(1, 0, 0, 0)])
    await s.sample([pixelCentre(0, 0, 0, 0)]) // 0/0 is now the most recent
    await s.sample([pixelCentre(2, 0, 0, 0)]) // evicts 1/0
    await s.sample([pixelCentre(0, 0, 0, 0)]) // still cached
    await s.sample([pixelCentre(1, 0, 0, 0)]) // fetched again
    expect(tileFetches(fetchFn)).toEqual([
      'https://dem.test/2/0/0.webp',
      'https://dem.test/2/1/0.webp',
      'https://dem.test/2/2/0.webp',
      'https://dem.test/2/1/0.webp',
    ])
  })

  it('returns null where there is no tile (404 or 204)', async () => {
    const s = sampler(fakeFetch((x) => (x === 0 ? 404 : x === 1 ? 204 : 200)))
    const out = await s.sample([pixelCentre(0, 0, 0, 0), pixelCentre(1, 0, 0, 0), pixelCentre(2, 0, 0, 0)])
    expect(out[0]).toBeNull()
    expect(out[1]).toBeNull()
    expect(out[2]).not.toBeNull()
  })

  it('rejects on other HTTP errors and retries the tile next time', async () => {
    let fail = true
    const fetchFn = fakeFetch(() => (fail ? 500 : 200))
    const s = sampler(fetchFn)
    await expect(s.sample([pixelCentre(0, 0, 0, 0)])).rejects.toThrow('500')
    fail = false
    await expect(s.sample([pixelCentre(0, 0, 0, 0)])).resolves.toHaveLength(1)
  })

  it('rejects without a key', async () => {
    await expect(sampler(fakeFetch(), { key: null }).sample([[0, 0]])).rejects.toThrow('No Maptiler key')
  })

  it('returns an empty list for no points without fetching', async () => {
    const fetchFn = fakeFetch()
    expect(await sampler(fetchFn).sample([])).toEqual([])
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('rejects with an AbortError when the signal aborts', async () => {
    const controller = new AbortController()
    const pending = sampler().sample([pixelCentre(0, 0, 0, 0)], controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await expect(sampler().sample([[0, 0]], controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})
