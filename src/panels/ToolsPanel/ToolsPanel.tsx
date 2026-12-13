import styles from './ToolsPanel.module.css'
import { useMunterStore } from '../../store/munter'
import { useTemperatureStore } from '../../store/temperature'

interface ToolSpec {
  id: string
  icon: string
  title: string
  hint: string
  open: () => void
  active: boolean
}

// The Tools tab: calculators that open in the detail panel's place.
export function ToolsPanel(): JSX.Element {
  const munterOpen = useMunterStore((s) => s.open)
  const openMunter = useMunterStore((s) => s.openManual)
  const temperatureOpen = useTemperatureStore((s) => s.open)
  const openTemperature = useTemperatureStore((s) => s.openCalculator)

  const tools: ToolSpec[] = [
    {
      id: 'time',
      icon: '⏱',
      title: 'Time estimate',
      hint: 'Munter time for legs you type in or a GPX file',
      open: openMunter,
      active: munterOpen,
    },
    {
      id: 'temperature',
      icon: '🌡',
      title: 'Temperature by elevation',
      hint: 'From one reading, every 100 m up and down',
      open: openTemperature,
      active: temperatureOpen,
    },
  ]

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>Tools</h2>
      <ul className={styles.list}>
        {tools.map((tool) => (
          <li key={tool.id}>
            <button type="button" className={styles.item} aria-pressed={tool.active} onClick={tool.open}>
              <span aria-hidden="true" className={styles.icon}>{tool.icon}</span>
              <span className={styles.text}>
                <span className={styles.title}>{tool.title}</span>
                <span className={styles.hint}>{tool.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
