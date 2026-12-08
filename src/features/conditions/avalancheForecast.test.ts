import {
  avalancheForecastUrl,
  parseLikelihood,
  dayKeyInZone,
  fetchAvalancheForecast,
  htmlToText,
  parseAvalancheForecast,
  ratingsForDay,
  safeForecastUrl,
} from './avalancheForecast'

// Synthetic, shaped like the API's point product. No Avalanche Canada data is
// committed to this repo.
function product(overrides: Record<string, unknown> = {}, report: Record<string, unknown> = {}): unknown {
  const band = (value: string, displayText: string) => ({ display: 'x', rating: { value, display: displayText } })
  return {
    id: 'forecast-1',
    url: 'https://avalanche.ca/forecasts/forecast-1',
    type: 'avalancheforecast',
    owner: { value: 'avalanche-canada', display: 'Avalanche Canada' },
    report: {
      title: 'Test Range',
      dateIssued: '2026-12-04T23:00:00Z',
      validUntil: '2026-12-05T23:00:00Z',
      timezone: 'America/Vancouver',
      highlights: '<p>Wind slabs at <b>upper</b> elevations.</p><p>Second line.</p>',
      confidence: { rating: { value: 'moderate', display: 'Moderate' }, statements: ['Few observations.'] },
      dangerRatings: [
        {
          date: { value: '2026-12-05T23:00:00Z', display: 'Saturday' },
          ratings: { alp: band('considerable', '3 - Considerable'), tln: band('moderate', '2 - Moderate'), btl: band('low', '1 - Low') },
        },
        {
          date: { value: '2026-12-06T23:00:00Z', display: 'Sunday' },
          ratings: { alp: band('norating', 'No Rating') },
        },
      ],
      problems: [
        {
          type: { value: 'windslab', display: 'Wind Slab' },
          comment: '<p>Wind-loaded <b>slopes</b>.</p><p>Second line.</p>',
          data: {
            elevations: [{ value: 'alp', display: 'Alpine' }, { value: 'tln', display: 'Treeline' }],
            aspects: [{ value: 'nw' }, { value: 'n' }, { value: 'e' }],
            likelihood: { value: 'possible', display: 'Possible' },
            expectedSize: { min: '1.0', max: '2.0' },
          },
        },
        { type: null },
      ],
      terrainAndTravelAdvice: ['Avoid <i>cross-loaded</i> features.', ''],
      message: null,
      ...report,
    },
    ...overrides,
  }
}

describe('avalancheForecastUrl', () => {
  it('asks for the product at a point', () => {
    expect(avalancheForecastUrl(49.50412, -115.06349)).toBe(
      'https://api.avalanche.ca/forecasts/en/products/point?lat=49.5041&long=-115.0635',
    )
  })
})

describe('htmlToText', () => {
  it('keeps the words and the paragraphs, drops the markup', () => {
    expect(htmlToText('<p>One <a href="x">two</a></p><p>three</p>')).toBe('One two\nthree')
    expect(htmlToText('a<br>b')).toBe('a\nb')
  })

  it('never builds live markup', () => {
    expect(htmlToText('<img src=x onerror="alert(1)">hi<script>alert(2)</script>')).toBe('hialert(2)')
  })

  it('treats anything else as empty', () => {
    expect(htmlToText(null)).toBe('')
    expect(htmlToText(42)).toBe('')
  })
})

describe('safeForecastUrl', () => {
  it('links only to https pages on known forecast sites', () => {
    expect(safeForecastUrl('https://avalanche.ca/forecasts/x')).toBe('https://avalanche.ca/forecasts/x')
    expect(safeForecastUrl('https://www.pc.gc.ca/en/x')).toBe('https://www.pc.gc.ca/en/x')
    expect(safeForecastUrl('http://avalanche.ca/forecasts/x')).toBeNull()
    expect(safeForecastUrl('https://avalanche.ca.evil.example/x')).toBeNull()
    expect(safeForecastUrl('javascript:alert(1)')).toBeNull()
    expect(safeForecastUrl('Parks Canada')).toBeNull()
  })
})

describe('dayKeyInZone', () => {
  it('reads the date in the bulletin’s time zone', () => {
    // 06:00 UTC is still the previous evening in Vancouver (UTC-8, or UTC-7
    // under BC's permanent daylight time in newer tz data).
    expect(dayKeyInZone('2026-12-06T06:00:00Z', 'America/Vancouver')).toBe('2026-12-05')
    expect(dayKeyInZone('2026-12-06T07:00:00Z', 'Not/AZone')).toBe('2026-12-06')
    expect(dayKeyInZone('nope', 'UTC')).toBeNull()
  })
})

describe('parseLikelihood', () => {
  it('reads a range in either order', () => {
    expect(parseLikelihood({ value: 'likely_possible' })).toEqual({
      label: 'Possible to likely',
      range: { min: 1, max: 2 },
    })
    expect(parseLikelihood({ value: 'unlikely_possible', display: 'Unlikely - Possible' })).toEqual({
      label: 'Unlikely to possible',
      range: { min: 0, max: 1 },
    })
  })

  it('tells very likely and unlikely from likely', () => {
    expect(parseLikelihood({ value: 'very_likely' }).range).toEqual({ min: 3, max: 3 })
    expect(parseLikelihood({ display: 'Very Likely - Certain' }).range).toEqual({ min: 3, max: 4 })
    expect(parseLikelihood({ value: 'unlikely' }).range).toEqual({ min: 0, max: 0 })
  })

  it('keeps wording that is off the scale', () => {
    expect(parseLikelihood({ value: 'odd', display: 'Odd' })).toEqual({ label: 'Odd', range: null })
    expect(parseLikelihood(null)).toEqual({ label: null, range: null })
  })
})

describe('parseAvalancheForecast', () => {
  it('reads the bulletin', () => {
    const f = parseAvalancheForecast(product())!
    expect(f).toMatchObject({
      id: 'forecast-1',
      title: 'Test Range',
      owner: 'Avalanche Canada',
      url: 'https://avalanche.ca/forecasts/forecast-1',
      issued: '2026-12-04T23:00:00Z',
      highlights: 'Wind slabs at upper elevations.\nSecond line.',
      confidence: 'Moderate',
      confidenceStatements: ['Few observations.'],
      advice: ['Avoid cross-loaded features.'],
      message: null,
    })
    expect(f.days.map((d) => d.dayKey)).toEqual(['2026-12-05', '2026-12-06'])
    expect(f.days[0].ratings).toEqual({
      alp: { value: 'considerable', label: '3 - Considerable' },
      tln: { value: 'moderate', label: '2 - Moderate' },
      btl: { value: 'low', label: '1 - Low' },
    })
    expect(f.problems).toEqual([
      {
        type: 'Wind Slab',
        comment: 'Wind-loaded slopes.\nSecond line.',
        elevations: ['alp', 'tln'],
        aspects: ['N', 'E', 'NW'],
        likelihood: 'Possible',
        likelihoodRange: { min: 1, max: 1 },
        sizeMin: 1,
        sizeMax: 2,
      },
    ])
  })

  it('reads elevations by name when the value is missing', () => {
    const f = parseAvalancheForecast(
      product({}, {
        problems: [{ type: { display: 'Persistent Slab' }, data: { elevations: [{ display: 'Below Treeline' }, { value: 'alp' }] } }],
      }),
    )!
    expect(f.problems[0]).toMatchObject({ elevations: ['alp', 'btl'], likelihood: null, sizeMin: null })
  })

  it('is null where no forecast region covers the point', () => {
    expect(parseAvalancheForecast({ id: '', report: { id: '', dangerRatings: null } })).toBeNull()
  })

  it('reads an out-of-season product as a message without ratings', () => {
    const f = parseAvalancheForecast(
      product({}, { dangerRatings: null, problems: null, highlights: '', message: '<p>Spring conditions.</p>' }),
    )!
    expect(f.days).toEqual([])
    expect(f.problems).toEqual([])
    expect(f.message).toBe('Spring conditions.')
  })

  it('drops a link it does not trust and names Parks Canada', () => {
    const f = parseAvalancheForecast(
      product({ url: 'Parks Canada', owner: { value: 'parks-glacier', display: 'Parks Canada' } }),
    )!
    expect(f.url).toBeNull()
    expect(f.owner).toBe('Parks Canada')
  })

  it('rejects a response that is not an object', () => {
    expect(() => parseAvalancheForecast('nope')).toThrow('no data')
  })
})

describe('ratingsForDay', () => {
  it('finds the day, or nothing past the bulletin', () => {
    const f = parseAvalancheForecast(product())!
    expect(ratingsForDay(f, '2026-12-06')?.ratings.alp?.value).toBe('norating')
    expect(ratingsForDay(f, '2026-12-09')).toBeNull()
  })
})

describe('fetchAvalancheForecast', () => {
  it('fetches and parses, and fails on HTTP errors', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify(product())))
    expect((await fetchAvalancheForecast(49.5, -115, ok as unknown as typeof fetch))?.id).toBe('forecast-1')
    const bad = vi.fn(async () => new Response('', { status: 503 }))
    await expect(fetchAvalancheForecast(49.5, -115, bad as unknown as typeof fetch)).rejects.toThrow('503')
  })
})
