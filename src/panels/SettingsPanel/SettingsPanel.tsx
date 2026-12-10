import { useState } from 'react'
import styles from './SettingsPanel.module.css'
import { useSettingsStore } from '../../store/settings'
import { OVERLAY_OPACITY_MAX, OVERLAY_OPACITY_MIN, useUiStore } from '../../store/ui'
import { TagManager } from './TagManager'
import { BackupSection } from './BackupSection'
import { AccountSection } from './AccountSection'
import { AtesAreasSection } from './AtesAreasSection'
import { useMunterStore } from '../../store/munter'
import { SPLIT_THRESHOLD_MAX_M, SPLIT_THRESHOLD_MIN_M } from '../../features/munter/munter'
import { TREELINE_MAX_M } from '../../features/aspectSummary/aspectSummary'
import { requestMapRebuild } from '../../store/mapRebuild'

const MAPTILER_KEYS_URL = 'https://cloud.maptiler.com/account/keys/'

export function SettingsPanel() {
  const maptilerKey = useSettingsStore((s) => s.maptilerKey)
  const setMaptilerKey = useSettingsStore((s) => s.setMaptilerKey)
  const maptilerKeySource = useSettingsStore((s) => s.maptilerKeySource)
  const hasServerKey = useSettingsStore((s) => s.serverMaptilerKey !== null)
  const terrainExaggeration = useUiStore((s) => s.terrainExaggeration)
  const setTerrainExaggeration = useUiStore((s) => s.setTerrainExaggeration)
  const overlayOpacity = useUiStore((s) => s.overlayOpacity)
  const setOverlayOpacity = useUiStore((s) => s.setOverlayOpacity)
  const atesOpacity = useUiStore((s) => s.atesOpacity)
  const setAtesOpacity = useUiStore((s) => s.setAtesOpacity)
  const navigationAidEnabled = useUiStore((s) => s.navigationAidEnabled)
  const setNavigationAidEnabled = useUiStore((s) => s.setNavigationAidEnabled)
  const munterThreshold = useMunterStore((s) => s.thresholdM)
  const setMunterThreshold = useMunterStore((s) => s.setThresholdM)
  const weatherStations = useSettingsStore((s) => s.weatherStations)
  const setWeatherStations = useSettingsStore((s) => s.setWeatherStations)
  const treelineBand = useSettingsStore((s) => s.treelineBand)
  const setTreelineBand = useSettingsStore((s) => s.setTreelineBand)
  // A value that would make the band invalid is dropped; the key change on
  // the inputs below then puts the saved value back.
  const [treelineRevision, setTreelineRevision] = useState(0)
  const commitTreeline = (edge: 'lowM' | 'highM', value: string) => {
    if (!setTreelineBand({ ...treelineBand, [edge]: Number(value) })) setTreelineRevision((r) => r + 1)
  }

  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)

  // Edit mode is true whenever the user has explicitly entered it OR no key
  // is set yet. Deriving (rather than mirroring) keeps the panel in sync if
  // the key is cleared by another part of the app.
  const isEditing = editing || maptilerKey === null

  const save = () => {
    const trimmed = draft.trim()
    if (trimmed.length === 0) return
    setMaptilerKey(trimmed)
    setDraft('')
    setEditing(false)
  }

  const startEdit = () => {
    setDraft('')
    setEditing(true)
  }

  const cancelEdit = () => {
    setDraft('')
    setEditing(false)
  }

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>Settings</h2>

      <AccountSection />

      <section className={styles.section}>
        <h3>Map defaults</h3>
        <label className={styles.field}>
          <span>Terrain exaggeration</span>
          <input
            type="range"
            aria-label="Terrain exaggeration"
            min={1}
            max={3}
            step={0.1}
            value={terrainExaggeration}
            onChange={(e) => setTerrainExaggeration(Number(e.target.value))}
          />
          <span className={styles.subtle}>{terrainExaggeration.toFixed(1)}×</span>
        </label>
        <label className={styles.field}>
          <span>Slope and aspect overlay opacity</span>
          <input
            type="range"
            aria-label="Overlay opacity"
            min={OVERLAY_OPACITY_MIN}
            max={OVERLAY_OPACITY_MAX}
            step={0.05}
            value={overlayOpacity}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
          />
          <span className={styles.subtle}>{Math.round(overlayOpacity * 100)}%</span>
        </label>
        <label className={styles.field}>
          <span>ATES zone opacity</span>
          <input
            type="range"
            aria-label="ATES opacity"
            min={OVERLAY_OPACITY_MIN}
            max={OVERLAY_OPACITY_MAX}
            step={0.05}
            value={atesOpacity}
            onChange={(e) => setAtesOpacity(Number(e.target.value))}
          />
          <span className={styles.subtle}>{Math.round(atesOpacity * 100)}%</span>
        </label>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={navigationAidEnabled}
            onChange={(e) => setNavigationAidEnabled(e.target.checked)}
          />
          <span>Show centre crosshair and position readout</span>
        </label>
        <div className={styles.column}>
          <div className={styles.row}>
            <button type="button" onClick={requestMapRebuild}>Redraw map</button>
          </div>
          <span className={styles.subtle}>
            If the map draws scrambled tiles (stretched icons or letters), this rebuilds it in
            place without reloading the page.
          </span>
        </div>
      </section>

      <section className={styles.section}>
        <h3>Weather stations</h3>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={weatherStations.enabled}
            onChange={(e) => setWeatherStations({ enabled: e.target.checked })}
          />
          <span>Show weather stations on the map</span>
        </label>
        <fieldset className={styles.choice} disabled={!weatherStations.enabled}>
          <legend>Station label</legend>
          <label className={styles.checkbox}>
            <input
              type="radio"
              name="weather-station-metric"
              checked={weatherStations.metric === 'snow24'}
              onChange={() => setWeatherStations({ metric: 'snow24' })}
            />
            <span>Snowfall in the last 24 hours (cm)</span>
          </label>
          <label className={styles.checkbox}>
            <input
              type="radio"
              name="weather-station-metric"
              checked={weatherStations.metric === 'temp'}
              onChange={() => setWeatherStations({ metric: 'temp' })}
            />
            <span>Air temperature (°C)</span>
          </label>
        </fieldset>
        <span className={styles.subtle}>
          Avalanche Canada&apos;s observation stations: circles over a wide area, labelled once you zoom in.
        </span>
      </section>

      <section className={styles.section}>
        <h3>Time calculator</h3>
        <label className={styles.field}>
          <span>Leg split threshold (m)</span>
          <input
            type="number"
            aria-label="Leg split threshold"
            min={SPLIT_THRESHOLD_MIN_M}
            max={SPLIT_THRESHOLD_MAX_M}
            step={5}
            // Keyed so a clamped value replaces what was typed.
            key={munterThreshold}
            defaultValue={munterThreshold}
            onBlur={(e) => setMunterThreshold(Number(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setMunterThreshold(Number(e.currentTarget.value))
            }}
          />
          <span className={styles.subtle}>
            Routes and tracks split into uphill and downhill legs at their high and low points.
            Climbs or drops smaller than this are ignored.
          </span>
        </label>
      </section>

      <section className={styles.section}>
        <h3>Elevation bands</h3>
        <div className={styles.row}>
          <label className={styles.field}>
            <span>Treeline from (m)</span>
            <input
              type="number"
              aria-label="Treeline from"
              min={0}
              max={TREELINE_MAX_M}
              step={50}
              key={`low-${treelineBand.lowM}-${treelineRevision}`}
              defaultValue={treelineBand.lowM}
              onBlur={(e) => commitTreeline('lowM', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTreeline('lowM', e.currentTarget.value)
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Alpine from (m)</span>
            <input
              type="number"
              aria-label="Alpine from"
              min={0}
              max={TREELINE_MAX_M}
              step={50}
              key={`high-${treelineBand.highM}-${treelineRevision}`}
              defaultValue={treelineBand.highM}
              onBlur={(e) => commitTreeline('highM', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTreeline('highM', e.currentTarget.value)
              }}
            />
          </label>
        </div>
        <span className={styles.subtle}>
          Below treeline, treeline and alpine, as in an avalanche bulletin. Used by the aspect and
          elevation summary of routes and tracks.
        </span>
      </section>

      <section className={styles.section}>
        <h3>Tags</h3>
        <TagManager />
      </section>

      <section className={styles.section}>
        <h3>ATES areas</h3>
        <AtesAreasSection />
      </section>

      <section className={styles.section}>
        <h3>Maptiler</h3>
        {!isEditing && maptilerKey !== null ? (
          <>
            <div className={styles.row}>
              <span className={styles.subtle}>
                {maptilerKeySource === 'server' ? 'Key from server' : 'Key set'} ({maptilerKey.slice(0, 4)}…)
              </span>
              <button type="button" onClick={startEdit}>Replace</button>
              {maptilerKeySource === 'local' && hasServerKey && (
                // Clearing this browser's key falls back to the server's.
                <button type="button" onClick={() => setMaptilerKey(null)}>Use server key</button>
              )}
            </div>
            <a
              className={styles.subtle}
              href={MAPTILER_KEYS_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Manage keys at maptiler.com →
            </a>
          </>
        ) : (
          <div className={styles.column}>
            <label className={styles.field}>
              <span>Maptiler API key</span>
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={draft}
                // Strip whitespace at input time so a paste from a
                // line-wrapped terminal can't slip embedded newlines into
                // the stored key.
                onChange={(e) => setDraft(e.target.value.replace(/\s/g, ''))}
              />
            </label>
            <div className={styles.row}>
              <button type="button" onClick={save}>Save key</button>
              {maptilerKey !== null && (
                <button type="button" onClick={cancelEdit}>Cancel</button>
              )}
            </div>
            <a
              className={styles.subtle}
              href={MAPTILER_KEYS_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Get a free Maptiler key →
            </a>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h3>Backup</h3>
        <BackupSection />
        <p className={styles.subtle}>
          Your library is stored on your Couloir server, which keeps daily snapshots.
          Export a backup to keep a copy somewhere else.
        </p>
      </section>
    </div>
  )
}
