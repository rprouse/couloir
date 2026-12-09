import { useMemo, useState, type CSSProperties } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { SnowpackNote } from '../../types'
import { MOBILE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery'
import { formatDay, phaseRanges, SEASON_PHASES, type SeasonPhaseDates } from './season'
import { redFlagDays, seasonChartData, spanPosition, type ChartDay, type SeasonChartData } from './seasonChartData'
import { PROBLEM_TYPES } from './snowpackConstants'
import { noteChips, problemSpans, problemText, type ProblemSpan } from './summary'
import styles from './SeasonChart.module.css'

// Width of the label column on the left of every chart and ribbon row, and
// the right margin, so the day columns line up across all of them.
const GUTTER_DESKTOP = 116
const GUTTER_MOBILE = 40
const RIGHT = 8
const SYNC_ID = 'snowpack-season'

const PROBLEM_SHORT = new Map(PROBLEM_TYPES.map((p) => [p.id, p.short]))
const PROBLEM_LABEL = new Map(PROBLEM_TYPES.map((p) => [p.id, p.label]))

interface Props {
  notes: SnowpackNote[]          // one season's notes, in date order
  season: string
  phases: SeasonPhaseDates
  /** A day with notes was clicked. */
  onDayClick: (date: string) => void
}

// Phase 25: the season at a glance. New snow and temperature are two charts
// (different units, so never one chart with two y-axes) on one day axis, with
// the avalanche problems as a ribbon underneath on the same axis.
export function SeasonChart({ notes, season, phases, onDayClick }: Props): JSX.Element {
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const gutter = isMobile ? GUTTER_MOBILE : GUTTER_DESKTOP
  const data = useMemo(() => seasonChartData(notes, season), [notes, season])
  const notesById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  const bands = useMemo(() => phaseBands(data, season, phases), [data, season, phases])
  const hasSnow = data.days.some((d) => d.newSnow !== null)
  const hasTemps = data.days.some((d) => d.low !== null || d.high !== null)

  const onChartClick = (state: { activeLabel?: string | number } | null) => {
    const date = state?.activeLabel
    if (typeof date !== 'string') return
    if (data.days.some((d) => d.date === date && d.noteIds.length > 0)) onDayClick(date)
  }

  const tooltip = (
    <Tooltip
      content={<DayTooltip notesById={notesById} />}
      cursor={{ fill: 'var(--color-text)', fillOpacity: 0.06 }}
      isAnimationActive={false}
    />
  )
  const xAxis = (showTicks: boolean) => (
    <XAxis
      dataKey="date"
      ticks={data.monthTicks}
      tickFormatter={formatMonth}
      interval={0}
      stroke="var(--color-border)"
      tick={showTicks ? { fill: 'var(--color-text-dim)', fontSize: 11 } : false}
      tickLine={false}
      height={showTicks ? 22 : 1}
    />
  )
  const phaseAreas = (labelled: boolean) =>
    bands.map((b, i) => (
      <ReferenceArea
        key={b.id}
        x1={b.x1}
        x2={b.x2}
        fill={i % 2 === 0 ? 'var(--color-bg-1)' : 'var(--color-bg-0)'}
        fillOpacity={1}
        ifOverflow="hidden"
        label={labelled ? { value: b.label, position: 'insideTopLeft', fill: 'var(--color-text-dim)', fontSize: 11 } : undefined}
      />
    ))

  return (
    <section className={styles.chart} aria-label="Season charts" style={{ '--gutter': `${gutter}px`, '--right': `${RIGHT}px` } as CSSProperties}>
      <figure className={styles.figure}>
        <figcaption className={styles.caption}>New snow (cm)</figcaption>
        {hasSnow ? (
          <div data-testid="snow-chart">
            <ResponsiveContainer width="100%" height={isMobile ? 120 : 150}>
              <ComposedChart data={data.days} syncId={SYNC_ID} margin={{ top: 6, right: RIGHT, bottom: 0, left: 0 }}
                barCategoryGap={1} onClick={onChartClick}>
                {phaseAreas(true)}
                <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="2 4" />
                {xAxis(false)}
                <YAxis width={gutter} allowDecimals={false} stroke="var(--color-border)"
                  tick={{ fill: 'var(--color-text-dim)', fontSize: 11 }} tickLine={false} />
                {tooltip}
                <Bar dataKey="newSnow" name="New snow" fill="var(--color-accent-cool)" radius={[4, 4, 0, 0]}
                  maxBarSize={12} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className={styles.none}>No new snow recorded.</p>
        )}
      </figure>

      <figure className={styles.figure}>
        <figcaption className={styles.caption}>Temperature (°C), daily low to high</figcaption>
        {hasTemps ? (
          <div data-testid="temp-chart">
            <ResponsiveContainer width="100%" height={isMobile ? 120 : 150}>
              <ComposedChart data={data.days} syncId={SYNC_ID} margin={{ top: 6, right: RIGHT, bottom: 0, left: 0 }}
                onClick={onChartClick}>
                {phaseAreas(false)}
                <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="2 4" />
                {xAxis(true)}
                <YAxis width={gutter} allowDecimals={false} stroke="var(--color-border)"
                  tick={{ fill: 'var(--color-text-dim)', fontSize: 11 }} tickLine={false} />
                <ReferenceLine y={0} stroke="var(--color-text-dim)" strokeDasharray="3 3" />
                {tooltip}
                <Area dataKey="range" name="Range" stroke="none" fill="var(--color-accent-cool)" fillOpacity={0.22}
                  connectNulls isAnimationActive={false} activeDot={false} />
                <Line dataKey="high" name="High" stroke="var(--color-accent-cool)" strokeWidth={2} dot={false}
                  connectNulls isAnimationActive={false} />
                <Line dataKey="low" name="Low" stroke="var(--color-accent-cool)" strokeWidth={2} dot={false}
                  connectNulls isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className={styles.none}>No temperatures recorded.</p>
        )}
      </figure>

      <ProblemRibbon notes={notes} data={data} bands={bands} />
    </section>
  )
}

interface PhaseBand {
  id: string
  label: string
  x1: string
  x2: string
  /** Fraction of the axis where the phase starts, for the ribbon's dividers. */
  left: number
}

// The phases that fall inside the axis, clipped to it.
function phaseBands(data: SeasonChartData, season: string, phases: SeasonPhaseDates): PhaseBand[] {
  const ranges = phaseRanges(season, phases)
  const bands: PhaseBand[] = []
  for (const { id, label } of SEASON_PHASES) {
    const x1 = ranges[id].start < data.start ? data.start : ranges[id].start
    const x2 = ranges[id].end > data.end ? data.end : ranges[id].end
    if (x1 > x2) continue
    bands.push({ id, label, x1, x2, left: spanPosition(data, x1, x1).left })
  }
  return bands
}

function formatMonth(date: string): string {
  const d = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1)
  return d.toLocaleDateString(undefined, { month: 'short' })
}

interface TooltipProps {
  active?: boolean
  label?: string
  payload?: { payload: ChartDay }[]
  notesById: Map<string, SnowpackNote>
}

function DayTooltip({ active, label, payload, notesById }: TooltipProps): JSX.Element | null {
  const day = payload?.[0]?.payload
  if (!active || !label || !day) return null
  const dayNotes = day.noteIds.map((id) => notesById.get(id)).filter((n): n is SnowpackNote => n !== undefined)
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipDate}>{formatDay(label, { weekday: true })}</div>
      {dayNotes.length === 0 ? (
        <div className={styles.tooltipMuted}>No note</div>
      ) : (
        dayNotes.map((n) => {
          const chips = noteChips(n)
          return (
            <div key={n.id} className={styles.tooltipNote}>
              {chips.length > 0 ? chips.map((c) => c.text).join(' · ') : n.notes.slice(0, 80)}
            </div>
          )
        })
      )}
      {dayNotes.length > 0 && <div className={styles.tooltipMuted}>Click to open</div>}
    </div>
  )
}

interface Selected {
  key: string
  text: string
}

function ProblemRibbon({ notes, data, bands }: { notes: SnowpackNote[]; data: SeasonChartData; bands: PhaseBand[] }): JSX.Element {
  const rows = useMemo(() => problemSpans(notes), [notes])
  const flags = useMemo(() => redFlagDays(data), [data])
  const [selected, setSelected] = useState<Selected | null>(null)

  const spanText = (type: string, span: ProblemSpan): string => {
    const dates = span.start === span.end ? formatDay(span.start) : `${formatDay(span.start)} – ${formatDay(span.end)}`
    return `${PROBLEM_LABEL.get(span.latest.type) ?? type}, ${dates}. Latest: ${problemText(span.latest)}`
  }
  const dividers = bands.slice(1).map((b) => (
    <span key={b.id} className={styles.divider} style={{ left: `${b.left * 100}%` }} aria-hidden="true" />
  ))

  if (rows.length === 0 && flags.length === 0) {
    return (
      <figure className={styles.figure}>
        <figcaption className={styles.caption}>Avalanche problems</figcaption>
        <p className={styles.none}>No avalanche problems or red flags recorded.</p>
      </figure>
    )
  }

  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>Avalanche problems</figcaption>
      <div className={styles.ribbon} role="list" aria-label="Avalanche problems through the season">
        {rows.map((row) => (
          <div key={row.type} className={styles.ribbonRow} role="listitem">
            <span className={styles.ribbonLabel} title={PROBLEM_LABEL.get(row.type)}>{PROBLEM_SHORT.get(row.type)}</span>
            <div className={styles.track}>
              {dividers}
              {row.spans.map((span) => {
                const pos = spanPosition(data, span.start, span.end)
                const key = `${row.type}-${span.start}`
                const text = spanText(row.type, span)
                return (
                  <button
                    key={key}
                    type="button"
                    className={styles.span}
                    style={{ left: `${pos.left * 100}%`, width: `${pos.width * 100}%` }}
                    aria-label={text}
                    aria-pressed={selected?.key === key}
                    onMouseEnter={() => setSelected({ key, text })}
                    onFocus={() => setSelected({ key, text })}
                    onClick={() => setSelected({ key, text })}
                  />
                )
              })}
            </div>
          </div>
        ))}
        {flags.length > 0 && (
          <div className={styles.ribbonRow} role="listitem">
            <span className={styles.ribbonLabel}>⚠ Red flags</span>
            <div className={styles.track}>
              {dividers}
              {flags.map((date) => {
                const pos = spanPosition(data, date, date)
                const key = `flag-${date}`
                const flagged = notes
                  .filter((n) => n.date === date && n.red_flags.length > 0)
                  .flatMap((n) => noteChips(n).filter((c) => c.kind === 'flags').map((c) => c.text.replace('⚠ ', '')))
                const text = `Red flags, ${formatDay(date)}: ${flagged.join(', ')}`
                return (
                  <button
                    key={key}
                    type="button"
                    className={styles.flag}
                    style={{ left: `${(pos.left + pos.width / 2) * 100}%` }}
                    aria-label={text}
                    aria-pressed={selected?.key === key}
                    onMouseEnter={() => setSelected({ key, text })}
                    onFocus={() => setSelected({ key, text })}
                    onClick={() => setSelected({ key, text })}
                  />
                )
              })}
            </div>
          </div>
        )}
      </div>
      <p className={styles.detail} aria-live="polite">
        {selected ? selected.text : 'Hover or tap a bar for its dates and where the problem was.'}
      </p>
    </figure>
  )
}
