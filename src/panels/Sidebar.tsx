import styles from './Sidebar.module.css'
import { useUiStore, type SidebarTab } from '../store/ui'
import { useMunterStore } from '../store/munter'
import { useRouteDrawStore } from '../store/routeDraw'
import { useSnowpackStore } from '../store/snowpack'
import { ReactNode } from 'react'
import { MOBILE_QUERY, useMediaQuery } from '../hooks/useMediaQuery'

interface TabSpec {
  id: SidebarTab
  label: string
  icon: string
}

// Layers and Search head the list; Settings sits at the foot, above About.
const TOP_TABS: ReadonlyArray<TabSpec> = [
  { id: 'layers', label: 'Layers', icon: '☰' },
  { id: 'search', label: 'Search', icon: '⌕' },
]
const SETTINGS_TAB: TabSpec = { id: 'settings', label: 'Settings', icon: '⚙' }

interface SidebarProps {
  panels: Partial<Record<SidebarTab, ReactNode>>
}

export function Sidebar({ panels }: SidebarProps) {
  const activeTab = useUiStore((s) => s.activeTab)
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)
  const setActiveTab = useUiStore((s) => s.setActiveTab)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed)
  const setAboutOpen = useUiStore((s) => s.setAboutOpen)
  const munterOpen = useMunterStore((s) => s.open)
  const openMunter = useMunterStore((s) => s.openManual)
  const drawing = useRouteDrawStore((s) => s.session !== null)
  const startDrawing = useRouteDrawStore((s) => s.startNew)
  const snowpackOpen = useSnowpackStore((s) => s.viewOpen)
  const openSnowpack = useSnowpackStore((s) => s.openView)
  const isMobile = useMediaQuery(MOBILE_QUERY)

  const onTab = (tab: SidebarTab) => {
    // Mobile bottom sheet: the active tab doubles as the close control.
    if (isMobile && !sidebarCollapsed && tab === activeTab) {
      setSidebarCollapsed(true)
      return
    }
    setActiveTab(tab)
    if (sidebarCollapsed) setSidebarCollapsed(false)
  }

  const tabButton = (tab: TabSpec) => (
    <button
      key={tab.id}
      type="button"
      className={styles.tabButton}
      aria-pressed={activeTab === tab.id}
      onClick={() => onTab(tab.id)}
    >
      <span aria-hidden="true" className={styles.tabIcon}>{tab.icon}</span>
      <span className={styles.tabLabel}>{tab.label}</span>
    </button>
  )

  return (
    <aside
      aria-label="Sidebar"
      className={styles.sidebar}
      data-collapsed={sidebarCollapsed ? 'true' : 'false'}
      data-mobile={isMobile ? 'true' : 'false'}
    >
      {/* The site icon (public/icons/icon.svg, also the favicon). Collapsed,
          only the icon shows; on mobile the brand is hidden (bottom sheet). */}
      <header className={styles.brand}>
        <img className={styles.brandIcon} src="/icons/icon.svg" alt="" />
        <h1 className={styles.brandTitle}>Couloir</h1>
      </header>
      <nav className={styles.tabs} aria-label="Sidebar tabs">
        {TOP_TABS.map(tabButton)}
        {/* Not a tab: opens the time calculator over the map, on manual legs. */}
        <button
          type="button"
          className={styles.tabButton}
          aria-pressed={munterOpen}
          onClick={openMunter}
        >
          <span aria-hidden="true" className={styles.tabIcon}>⏱</span>
          <span className={styles.tabLabel}>Time</span>
        </button>
        {/* Not a tab: starts drawing a new route on the map. */}
        <button
          type="button"
          className={styles.tabButton}
          aria-pressed={drawing}
          onClick={startDrawing}
        >
          <span aria-hidden="true" className={styles.tabIcon}>✎</span>
          <span className={styles.tabLabel}>Create Route</span>
        </button>
        {/* Not a tab: opens the snowpack journal's season view over the app. */}
        <button
          type="button"
          className={styles.tabButton}
          aria-pressed={snowpackOpen}
          onClick={() => openSnowpack()}
        >
          <span aria-hidden="true" className={styles.tabIcon}>❄</span>
          <span className={styles.tabLabel}>Snow</span>
        </button>
        {tabButton(SETTINGS_TAB)}
        {/* Not a tab: opens the About dialog over the map. */}
        <button type="button" className={styles.tabButton} onClick={() => setAboutOpen(true)}>
          <span aria-hidden="true" className={styles.tabIcon}>ⓘ</span>
          <span className={styles.tabLabel}>About</span>
        </button>
      </nav>
      {!sidebarCollapsed && panels[activeTab] !== undefined && (
        <div className={styles.content}>{panels[activeTab]}</div>
      )}
      <button
        type="button"
        className={styles.collapseButton}
        onClick={toggleSidebar}
        aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {sidebarCollapsed ? '›' : '‹'}
      </button>
    </aside>
  )
}
