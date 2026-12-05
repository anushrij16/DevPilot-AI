import { useEffect, useRef, useState } from 'react'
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

const workspaceName = import.meta.env.VITE_WORKSPACE_NAME?.trim() || 'Local workspace'
const userName = import.meta.env.VITE_USER_NAME?.trim() || 'Local developer'
const initials = (value: string) => value.split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase()
const workspaceInitial = initials(workspaceName)
const userInitial = initials(userName)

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
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [connection, setConnection] = useState<ConnectionState>({
    status: 'checking',
  })

  useEffect(() => {
    const syncPage = () => setPage(getPageFromHash())
    window.addEventListener('hashchange', syncPage)
    return () => window.removeEventListener('hashchange', syncPage)
  }, [])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      } else if (event.key === 'Escape') {
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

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

  const searchItems = (Object.entries(pageTitles) as [PageId, string][])
    .filter(([, title]) => title.toLowerCase().includes(searchQuery.trim().toLowerCase()))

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
          <div className="workspace-switcher">
            <span className="workspace-avatar">{workspaceInitial || 'LW'}</span>
            <span className="workspace-copy">
              <strong>{workspaceName}</strong>
              <small>Single-user development</small>
            </span>
          </div>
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
          <div className="profile-button">
            <span className="profile-avatar">{userInitial || 'LD'}</span>
            {!collapsed && (
              <>
                <span className="profile-copy">
                  <strong>{userName}</strong>
                  <small>Unauthenticated local mode</small>
                </span>
              </>
            )}
          </div>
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
                <span /> Local only
              </span>
            <button
              aria-keyshortcuts="Control+K Meta+K"
              aria-label="Search screens"
              className="search-trigger"
              onClick={() => setSearchOpen(true)}
              type="button"
            >
              <Icon name="search" size={16} />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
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
            <span>AI proposals are never applied or executed automatically</span>
          </footer>
        </div>
      </main>
      {searchOpen && (
        <div
          className="command-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSearchOpen(false)
          }}
        >
          <section aria-labelledby="screen-search-title" aria-modal="true" className="command-dialog" role="dialog">
            <h2 className="sr-only" id="screen-search-title">Search screens</h2>
            <label className="sr-only" htmlFor="screen-search">Search screens</label>
            <input
              autoComplete="off"
              id="screen-search"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search screens…"
              ref={searchInputRef}
              value={searchQuery}
            />
            <div className="command-results">
              {searchItems.map(([id, title]) => (
                <button
                  key={id}
                  onClick={() => {
                    navigate(id)
                    setSearchOpen(false)
                    setSearchQuery('')
                  }}
                  type="button"
                >
                  <span>{title}</span><Icon name="arrow-right" size={15} />
                </button>
              ))}
              {searchItems.length === 0 && <p>No screens match “{searchQuery}”.</p>}
            </div>
            <div className="command-hint">Use Ctrl K to open · Esc to close</div>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
