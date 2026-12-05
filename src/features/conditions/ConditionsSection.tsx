import { useEffect, useMemo } from 'react'
import type { LineStringZ } from '../../types'
import { useConditionsStore } from '../../store/conditions'
import { AvalancheForecastView } from './AvalancheForecastView'
import { WeatherView } from './WeatherView'
import { conditionsDays, dayLabel, longDayLabel } from './conditionsDays'
import shared from '../../panels/DetailPanel/DetailPanel.shared.module.css'
import styles from './Conditions.module.css'

interface Props {
  routeId: string
  geojson: LineStringZ
}

// Phase 19 (issue #38): the conditions for a route on a chosen day, the
// avalanche forecast and the weather, in the route's detail panel. Collapsible;
// it only fetches while open.
export function ConditionsSection({ routeId, geojson }: Props): JSX.Element {
  const open = useConditionsStore((s) => s.open)
  const setOpen = useConditionsStore((s) => s.setOpen)
  const load = useConditionsStore((s) => s.load)
  const clear = useConditionsStore((s) => s.clear)
  const loadedId = useConditionsStore((s) => s.routeId)
  const points = useConditionsStore((s) => s.points)
  const avalanche = useConditionsStore((s) => s.avalanche)
  const weather = useConditionsStore((s) => s.weather)
  const day = useConditionsStore((s) => s.day)
  const setDay = useConditionsStore((s) => s.setDay)
  const weatherPoint = useConditionsStore((s) => s.weatherPoint)
  const setWeatherPoint = useConditionsStore((s) => s.setWeatherPoint)
  const variable = useConditionsStore((s) => s.variable)
  const setVariable = useConditionsStore((s) => s.setVariable)

  useEffect(() => {
    if (open) void load(routeId, geojson)
  }, [open, load, routeId, geojson])
  useEffect(() => () => clear(), [clear, routeId])

  const days = useMemo(() => conditionsDays(weather.trailhead.data), [weather.trailhead.data])
  const dayKey = day && days.includes(day) ? day : days[0]
  const current = loadedId === routeId

  return (
    <section className={shared.section} data-testid="conditions">
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <h3>Conditions</h3>
        <span className={styles.chevron} aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>

      {open && current && points && (
        <>
          <div className={styles.days} role="group" aria-label="Day">
            {days.map((key, i) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === dayKey}
                title={longDayLabel(key)}
                onClick={() => setDay(key)}
              >
                {dayLabel(key, i)}
              </button>
            ))}
          </div>
          <AvalancheForecastView state={avalanche} dayKey={dayKey} />
          <WeatherView
            points={points}
            weather={weather}
            weatherPoint={weatherPoint}
            onWeatherPoint={setWeatherPoint}
            variable={variable}
            onVariable={setVariable}
            dayKey={dayKey}
          />
          <p className={styles.caveat}>
            Forecasts are for planning. Check the current bulletin and conditions before you go.
          </p>
        </>
      )}
      {open && current && !points && <p className={styles.note}>This route has no points to forecast for.</p>}
    </section>
  )
}
