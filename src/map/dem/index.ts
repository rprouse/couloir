import { browserCodec } from '../slope/browserCodec'
import { createDemTemplateLookup, type DemTemplateLookup } from '../slope/demTemplate'
import { useSettingsStore } from '../../store/settings'
import { createDemSampler, type DemSampler } from './demSampler'

// The app's DEM sampler and tiles.json lookup, made on first use. The lookup
// is shared with the overlay protocols (main.tsx). Tests swap the sampler with
// setDemSampler(), as they swap storage with setStorage().

let templates: DemTemplateLookup | null = null
let sampler: DemSampler | null = null

export function getDemTemplates(): DemTemplateLookup {
  templates ??= createDemTemplateLookup(fetch.bind(globalThis))
  return templates
}

export function getDemSampler(): DemSampler {
  sampler ??= createDemSampler({
    fetchFn: fetch.bind(globalThis),
    codec: browserCodec,
    getKey: () => useSettingsStore.getState().maptilerKey,
    templates: getDemTemplates(),
  })
  return sampler
}

export function setDemSampler(next: DemSampler | null): void {
  sampler = next
}
