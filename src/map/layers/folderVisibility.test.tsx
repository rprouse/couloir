import { render } from '@testing-library/react'
import { act } from 'react'
import { __mocks__ } from '../../test/mocks/maplibre-gl'
import { setMap } from '../../hooks/useMap'
import { useFoldersStore } from '../../store/folders'
import { useRoutesStore } from '../../store/routes'
import { useTracksStore } from '../../store/tracks'
import { useWaypointsStore } from '../../store/waypoints'
import { usePhotosStore } from '../../store/photos'
import { buildFolder, buildPhoto, buildRoute, buildTrack, buildWaypoint } from '../../storage/contract'
import { RoutesLayer } from './RoutesLayer'
import { TracksLayer } from './TracksLayer'
import { WaypointsLayer } from './WaypointsLayer'
import { PhotosLayer } from './PhotosLayer'

// Every map layer draws only items whose folder and own switch are on.

interface Data { features: Array<{ properties: { id: string } }> }

const sourceIds = (map: InstanceType<typeof __mocks__.MockMap>, sourceId: string): string[] => {
  const call = map.addSource.mock.calls.find(([id]) => id === sourceId) as [string, { data: Data }] | undefined
  return call ? call[1].data.features.map((f) => f.properties.id) : []
}

describe('map layers and folder visibility', () => {
  let map: InstanceType<typeof __mocks__.MockMap>

  beforeEach(() => {
    map = new __mocks__.MockMap()
    act(() => setMap(map as never))
    useFoldersStore.setState({
      folders: [buildFolder({ id: 'on' }), buildFolder({ id: 'off', name: 'Off', visible: false })],
    })
  })
  afterEach(() => {
    act(() => setMap(null))
    useFoldersStore.setState({ folders: [] })
    useRoutesStore.setState({ routes: [] })
    useTracksStore.setState({ tracks: [] })
    useWaypointsStore.setState({ waypoints: [] })
    usePhotosStore.setState({ photos: [] })
  })

  // shown, hidden item, item in a folder that's off, item in a folder that's on
  const cases = [
    {
      name: 'routes',
      source: 'routes-source',
      seed: () => useRoutesStore.setState({ routes: [
        buildRoute({ id: 'a' }), buildRoute({ id: 'b', hidden: true }),
        buildRoute({ id: 'c', folder_id: 'off' }), buildRoute({ id: 'd', folder_id: 'on' }),
      ] }),
      Layer: RoutesLayer,
    },
    {
      name: 'tracks',
      source: 'tracks-source',
      seed: () => useTracksStore.setState({ tracks: [
        buildTrack({ id: 'a' }), buildTrack({ id: 'b', hidden: true }),
        buildTrack({ id: 'c', folder_id: 'off' }), buildTrack({ id: 'd', folder_id: 'on' }),
      ] }),
      Layer: TracksLayer,
    },
    {
      name: 'waypoints',
      source: 'waypoints-source',
      seed: () => useWaypointsStore.setState({ waypoints: [
        buildWaypoint({ id: 'a' }), buildWaypoint({ id: 'b', hidden: true }),
        buildWaypoint({ id: 'c', folder_id: 'off' }), buildWaypoint({ id: 'd', folder_id: 'on' }),
      ] }),
      Layer: WaypointsLayer,
    },
    {
      name: 'photos',
      source: 'photos-source',
      seed: () => usePhotosStore.setState({ photos: [
        buildPhoto({ id: 'a' }), buildPhoto({ id: 'b', hidden: true }),
        buildPhoto({ id: 'c', folder_id: 'off' }), buildPhoto({ id: 'd', folder_id: 'on' }),
      ] }),
      Layer: PhotosLayer,
    },
  ]

  it.each(cases)('$name: leaves out hidden items and items in folders that are off', ({ source, seed, Layer }) => {
    seed()
    render(<Layer />)
    expect(sourceIds(map, source)).toEqual(['a', 'd'])
  })

  it('updates the source when a folder is switched', () => {
    useRoutesStore.setState({ routes: [buildRoute({ id: 'a', folder_id: 'on' })] })
    const setData = vi.fn()
    render(<RoutesLayer />)
    map.getSource.mockReturnValue({ type: 'geojson', setData } as never)

    act(() => useFoldersStore.setState({ folders: [buildFolder({ id: 'on', visible: false })] }))

    const last = setData.mock.calls.at(-1)?.[0] as Data
    expect(last.features).toEqual([])
  })
})
