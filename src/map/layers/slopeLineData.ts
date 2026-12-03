import { slopeRuns, type SlopeSample } from '../../features/slopeProfile/slopeProfile'

interface SlopeLineFeature {
  type: 'Feature'
  properties: { color: string }
  geometry: { type: 'LineString'; coordinates: [number, number][] }
}

export interface SlopeLineFeatureCollection {
  type: 'FeatureCollection'
  features: SlopeLineFeature[]
}

// One feature per run of samples in the same slope band. Stretches with no
// terrain data are left out, so the library line shows through there.
export function buildSlopeLineGeoJson(samples: readonly SlopeSample[]): SlopeLineFeatureCollection {
  const features: SlopeLineFeature[] = []
  for (const run of slopeRuns(samples)) {
    if (run.color === null) continue
    features.push({
      type: 'Feature',
      properties: { color: run.color },
      geometry: {
        type: 'LineString',
        coordinates: samples.slice(run.start, run.end + 1).map((s): [number, number] => [s.lng, s.lat]),
      },
    })
  }
  return { type: 'FeatureCollection', features }
}
