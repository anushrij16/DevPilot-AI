import { useEffect, useState } from 'react'
import { getHealth } from './api/client'
import ConnectionBadge from './components/ConnectionBadge'
import Icon, { type IconName } from './components/Icon'
import OverviewPage from './features/overview/OverviewPage'
import WorkspacePage, { type PageId } from './features/workspace/WorkspacePage'
import type { HealthResponse } from './types/api'

type ConnectionState =
  | { status: 'checking' }
  | { status: 'connected'; health: HealthResponse }
  | { status: 'error'; message: string }

type NavigationItem = {
  id: PageId
  label: string
  icon: IconName
}

const primaryNavigation: NavigationItem[] = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'repositories', label: 'Repositories', icon: 'repo' },
]

const analysisNavigation: NavigationItem[] = [
  { id: 'explorer', label: 'Repository explorer', icon: 'files' },
  { id: 'bugs', label: 'Bug detector', icon: 'bug' },
  { id: 'security', label: 'Security scanner', icon: 'shield' },
  { id: 'fixes', label: 'Code fixer', icon: 'wand' },
  { id: 'testing', label: 'Testing', icon: 'test' },
]

const workspaceNavigation: NavigationItem[] = [
  { id: 'agents', label: 'AI agents', icon: 'sparkles' },
  { id: 'documentation', label: 'Documentation', icon: 'book' },
  { id: 'pull-requests', label: 'Pull requests', icon: 'git-pull' },
]

const pageTitles: Record<PageId, string> = {
  overview: 'Overview',
  repositories: 'Repositories',
  explorer: 'Repository explorer',
  bugs: 'Bug detector',
  security: 'Security scanner',
  fixes: 'Code fixer',
  testing: 'Testing',
  agents: 'AI agents',
  documentation: 'Documentation',
  'pull-requests': 'Pull requests',
  settings: 'Settings',
}

function getPageFromHash(): PageId {
  const page = window.location.hash.replace(/^#\/?/, '')
  return isPageId(page) ? page : 'overview'
}

function isPageId(page: string): page is PageId {
  return Object.prototype.hasOwnProperty.call(pageTitles, page)
}

function App() {
  const [page, setPage] = useState<PageId>(() => getPageFromHash())
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [connection, setConnection] = useState<ConnectionState>({
    status: 'checking',
  })

  useEffect(() => {
    const syncPage = () => setPage(getPageFromHash())
    window.addEventListener('hashchange', syncPage)
    return () => window.removeEventListener('hashchange', syncPage)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then((health) => setConnection({ status: 'connected', health }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setConnection({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unexpected API error',
        })
      })
    return () => controller.abort()
  }, [])

  const navigate = (nextPage: PageId) => {
    window.location.hash = `/${nextPage}`
    setPage(nextPage)
    setMobileMenuOpen(false)
  }

  const renderNavigation = (items: NavigationItem[]) =>
    items.map((item) => (
      <button
        aria-current={page === item.id ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`nav-item ${page === item.id ? 'nav-item-active' : ''}`}
        key={item.id}
        onClick={() => navigate(item.id)}
        title={collapsed ? item.label : undefined}
        type="button"
      >
        <Icon name={item.icon} size={18} />
        {!collapsed && <span>{item.label}</span>}
        {!collapsed && item.id === 'pull-requests' && (
          <span className="nav-count">2</span>
        )}
      </button>
    ))

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}
      <aside
        className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''} ${
          mobileMenuOpen ? 'sidebar-mobile-open' : ''
        }`}
      >
        <div className="brand-row">
          <a
            aria-label="DevPilot AI home"
            className="brand-mark"
            href="#/overview"
            onClick={() => setMobileMenuOpen(false)}
          >
            <Icon name="brand" size={22} />
          </a>
          {!collapsed && (
            <a className="brand-name" href="#/overview">
              devpilot<span>.ai</span>
            </a>
          )}
          <button
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="icon-button sidebar-collapse"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            type="button"
          >
            <Icon name={collapsed ? 'chevron-right' : 'panel-left'} size={17} />
          </button>
        </div>

        {!collapsed && (
          <button className="workspace-switcher" type="button">
            <span className="workspace-avatar">A</span>
            <span className="workspace-copy">
              <strong>Acme Engineering</strong>
              <small>Personal workspace</small>
            </span>
            <Icon name="chevrons-up-down" size={15} />
          </button>
        )}

        <nav aria-label="Main navigation" className="side-navigation">
          <div className="nav-section">{renderNavigation(primaryNavigation)}</div>
          <div className="nav-section">
            {!collapsed && <p className="nav-heading">ANALYZE</p>}
            {renderNavigation(analysisNavigation)}
          </div>
          <div className="nav-section">
            {!collapsed && <p className="nav-heading">WORKSPACE</p>}
            {renderNavigation(workspaceNavigation)}
          </div>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-health">
            <ConnectionBadge status={connection.status} compact={collapsed} />
            {connection.status === 'checking' && !collapsed && (
              <div aria-label="Checking backend status" className="health-skeleton" role="status">
                <i /><i /><i />
              </div>
            )}
            {!collapsed && connection.status === 'connected' && (
              <span className="health-service">{connection.health.service}</span>
            )}
            {!collapsed && connection.status === 'error' && (
              <span className="health-service health-error" title={connection.message}>
                Backend unavailable
              </span>
            )}
          </div>
          <button
            aria-current={page === 'settings' ? 'page' : undefined}
            aria-label={collapsed ? 'Settings' : undefined}
            className={`nav-item ${page === 'settings' ? 'nav-item-active' : ''}`}
            onClick={() => navigate('settings')}
            title={collapsed ? 'Settings' : undefined}
            type="button"
          >
            <Icon name="settings" size={18} />
            {!collapsed && <span>Settings</span>}
          </button>
          <button className="profile-button" type="button">
            <span className="profile-avatar">JD</span>
            {!collapsed && (
              <>
                <span className="profile-copy">
                  <strong>Jordan Davis</strong>
                  <small>Free plan</small>
                </span>
                <Icon name="more" size={17} />
              </>
            )}
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button
            aria-label="Open navigation"
            className="icon-button mobile-menu-button"
            onClick={() => setMobileMenuOpen(true)}
            type="button"
          >
            <Icon name="menu" size={19} />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <Icon name="chevron-right" size={14} />
            <strong>{pageTitles[page]}</strong>
          </div>
          <div className="topbar-actions">
            <span className="demo-indicator">
              <span /> Demo workspace
            </span>
            <button aria-label="Search" className="search-trigger" type="button">
              <Icon name="search" size={16} />
              <span>Search</span>
              <kbd>⌘ K</kbd>
            </button>
            <button aria-label="Notifications" className="icon-button notification-button" type="button">
              <Icon name="bell" size={18} />
              <span className="notification-dot" />
            </button>
          </div>
        </header>

        <div className="page-scroll">
          <div className="page-content">
            {page === 'overview' ? (
              <OverviewPage onNavigate={navigate} />
            ) : (
              <WorkspacePage page={page} onNavigate={navigate} />
            )}
          </div>
          <footer className="page-footer">
            <span>DevPilot AI <span className="footer-separator">/</span> Human-reviewed by design</span>
            <span>Data shown in demo workspace is illustrative only</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
