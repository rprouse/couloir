import { buildFolder } from '../../storage/contract'
import { folderSummary, hiddenFolderIds, isSwitchedOn, offMapReason, selectShown, type Fileable } from './visibility'

const item = (over: Partial<Fileable & { id: string }> = {}) => ({
  id: 'i', folder_id: null, hidden: false, tags: [], ...over,
})

describe('hiddenFolderIds', () => {
  it('collects only the folders that are off', () => {
    const ids = hiddenFolderIds([buildFolder({ id: 'on' }), buildFolder({ id: 'off', visible: false })])
    expect([...ids]).toEqual(['off'])
  })
})

describe('isSwitchedOn', () => {
  const off = new Set(['f-off'])
  it.each([
    ['Unfiled, visible', item(), true],
    ['Unfiled, hidden', item({ hidden: true }), false],
    ['folder on, visible', item({ folder_id: 'f-on' }), true],
    ['folder on, hidden', item({ folder_id: 'f-on', hidden: true }), false],
    ['folder off, visible', item({ folder_id: 'f-off' }), false],
    ['folder off, hidden', item({ folder_id: 'f-off', hidden: true }), false],
  ])('%s → %s', (_label, it, expected) => {
    expect(isSwitchedOn(it, off)).toBe(expected)
  })
})

describe('selectShown', () => {
  const items = [
    item({ id: 'a' }),
    item({ id: 'b', hidden: true }),
    item({ id: 'c', folder_id: 'off' }),
    item({ id: 'd', tags: ['t1'] }),
    item({ id: 'e', folder_id: 'on', tags: ['t1'] }),
  ]

  it('drops hidden items and items in folders that are off', () => {
    expect(selectShown(items, new Set(['off']), []).map((i) => i.id)).toEqual(['a', 'd', 'e'])
  })

  it('applies the tag filter on top', () => {
    expect(selectShown(items, new Set(['off']), ['t1']).map((i) => i.id)).toEqual(['d', 'e'])
  })
})

describe('offMapReason', () => {
  const off = new Set(['off'])
  it('is null for an item on the map', () => {
    expect(offMapReason(item(), off, true, [])).toBeNull()
  })
  it('reports the broadest reason first', () => {
    const everything = item({ folder_id: 'off', hidden: true })
    expect(offMapReason(everything, off, false, ['t1'])).toBe('category')
    expect(offMapReason(everything, off, true, ['t1'])).toBe('folder')
    expect(offMapReason(item({ hidden: true }), off, true, ['t1'])).toBe('hidden')
    expect(offMapReason(item(), off, true, ['t1'])).toBe('tag')
  })
})

describe('folderSummary', () => {
  const onMap = (i: { hidden: boolean }) => !i.hidden

  it('counts total, shown and hidden, and flags a mixed folder', () => {
    const s = folderSummary([item(), item({ hidden: true }), item()], onMap)
    expect(s).toEqual({ total: 3, shown: 2, hiddenCount: 1, mixed: true })
  })

  it('is not mixed when every item is hidden or none is', () => {
    expect(folderSummary([item({ hidden: true }), item({ hidden: true })], onMap).mixed).toBe(false)
    expect(folderSummary([item(), item()], onMap).mixed).toBe(false)
    expect(folderSummary([], onMap)).toEqual({ total: 0, shown: 0, hiddenCount: 0, mixed: false })
  })

  it('uses the caller\'s idea of "on the map" for shown', () => {
    expect(folderSummary([item(), item()], () => false).shown).toBe(0)
  })
})
