import { useState, type FormEvent, type ReactNode } from 'react'
import Icon from '../../components/Icon'

export type PageId =
  | 'overview'
  | 'repositories'
  | 'explorer'
  | 'bugs'
  | 'security'
  | 'fixes'
  | 'testing'
  | 'agents'
  | 'documentation'
  | 'pull-requests'
  | 'settings'

interface WorkspacePageProps {
  page: Exclude<PageId, 'overview'>
  onNavigate: (page: PageId) => void
}

interface Repository {
  owner: string
  name: string
  url: string
  branch: string
}

type SeverityFilter = 'All severities' | 'High' | 'Medium' | 'Low'
type ProposalStatus = 'proposed' | 'approved' | 'changes-requested'

function isSeverityFilter(value: string): value is SeverityFilter {
  return ['All severities', 'High', 'Medium', 'Low'].includes(value)
}

const initialRepositories: Repository[] = [
  { owner: 'acme', name: 'storefront', url: 'https://github.com/acme/storefront', branch: 'main' },
  { owner: 'platform', name: 'api-gateway', url: 'https://github.com/platform/api-gateway', branch: 'develop' },
  { owner: 'acme', name: 'design-system', url: 'https://github.com/acme/design-system', branch: 'main' },
]

const pageCopy: Record<Exclude<PageId, 'overview'>, { eyebrow: string; description: string }> = {
  repositories: { eyebrow: 'YOUR CODEBASES', description: 'Connect repositories and keep an eye on their analysis lifecycle.' },
  explorer: { eyebrow: 'SOURCE CODE', description: 'Browse repository files and inspect source in one place.' },
  bugs: { eyebrow: 'CODE QUALITY', description: 'Review potential defects with context and suggested next steps.' },
  security: { eyebrow: 'APPLICATION SECURITY', description: 'Understand security findings and practical remediation guidance.' },
  fixes: { eyebrow: 'REVIEW WORKFLOW', description: 'Inspect proposed changes side by side before approving anything.' },
  testing: { eyebrow: 'QUALITY ASSURANCE', description: 'Explore generated test proposals and execution status.' },
  agents: { eyebrow: 'AUTOMATION', description: 'See agent roles, activity, and execution state at a glance.' },
  documentation: { eyebrow: 'KNOWLEDGE BASE', description: 'Preview repository documentation and API reference material.' },
  'pull-requests': { eyebrow: 'COLLABORATION', description: 'Review proposed changes before they move to GitHub.' },
  settings: { eyebrow: 'PREFERENCES', description: 'Manage workspace preferences and integration connection status.' },
}

function WorkspacePage({ page, onNavigate }: WorkspacePageProps) {
  const [repositories, setRepositories] = useState(initialRepositories)
  const [repositoryUrl, setRepositoryUrl] = useState('')
  const [repositoryError, setRepositoryError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedFile, setSelectedFile] = useState('src/auth/session.ts')
  const [proposalStatus, setProposalStatus] = useState<ProposalStatus>('proposed')
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('All severities')
  const [testPreview, setTestPreview] = useState(false)
  const [pullRequestStates, setPullRequestStates] = useState<Record<string, string>>({})

  const pageHeading = page === 'pull-requests' ? 'Pull requests' : pageCopy[page].eyebrow === 'PREFERENCES' ? 'Settings' : headingFor(page)
  const description = pageCopy[page].description

  const addDemoRepository = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRepositoryError('')
    setNotice('')
    let parsed: URL
    try {
      parsed = new URL(repositoryUrl.trim())
    } catch {
      setRepositoryError('Enter a valid GitHub repository URL, such as https://github.com/owner/repository.')
      return
    }
    const parts = parsed.pathname.split('/').filter(Boolean)
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'github.com' ||
      parsed.port !== '' ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      parts.length !== 2
    ) {
      setRepositoryError('Use an HTTPS GitHub URL in owner/repository format, without extra path segments.')
      return
    }
    const [owner, rawName] = parts
    const name = rawName.replace(/\.git$/i, '')
    if (repositories.some((repo) => repo.owner.toLowerCase() === owner.toLowerCase() && repo.name.toLowerCase() === name.toLowerCase())) {
      setRepositoryError('This repository is already listed in the demo workspace.')
      return
    }
    setRepositories((current) => [{ owner, name, url: `https://github.com/${owner}/${name}`, branch: 'default' }, ...current])
    setRepositoryUrl('')
    setNotice('Added to this browser demo only. No API request was made.')
  }

  const markPullRequest = (id: string, state: string) => {
    setPullRequestStates((current) => ({ ...current, [id]: state }))
  }

  return (
    <>
      <PageHeading
        title={pageHeading}
        description={description}
        onRefresh={() => setNotice('Demo view refreshed. No repository analysis was started.')}
      />
      {notice && <div className="inline-notice" role="status"><Icon name="circle-help" size={16} /> {notice}<button aria-label="Dismiss notice" onClick={() => setNotice('')} type="button"><Icon name="x" size={15} /></button></div>}
      <div className="page-demo-note"><span className="demo-pill">DEMO DATA</span><span>Illustrative interface only. Findings, code, test output and workflows below are not real analysis.</span></div>

      {page === 'repositories' && (
        <RepositoriesPage
          error={repositoryError}
          onAdd={addDemoRepository}
          onNavigate={onNavigate}
          repositories={repositories}
          url={repositoryUrl}
          setUrl={setRepositoryUrl}
        />
      )}
      {page === 'explorer' && <ExplorerPage selectedFile={selectedFile} onSelectFile={setSelectedFile} />}
      {page === 'bugs' && <FindingsPage filter={severityFilter} onFilterChange={setSeverityFilter} type="bug" />}
      {page === 'security' && <FindingsPage filter={severityFilter} onFilterChange={setSeverityFilter} type="security" />}
      {page === 'fixes' && <FixesPage onDecision={setProposalStatus} status={proposalStatus} />}
      {page === 'testing' && <TestingPage preview={testPreview} onRun={() => setTestPreview(true)} />}
      {page === 'agents' && <AgentsPage />}
      {page === 'documentation' && <DocumentationPage />}
      {page === 'pull-requests' && <PullRequestsPage states={pullRequestStates} onUpdate={markPullRequest} />}
      {page === 'settings' && <SettingsPage />}
    </>
  )
}

function headingFor(page: Exclude<PageId, 'overview'>): string {
  const headings: Record<Exclude<PageId, 'overview'>, string> = {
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
  return headings[page]
}

function PageHeading({ title, description, onRefresh }: { title: string; description: string; onRefresh: () => void }) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{title === 'Settings' ? 'WORKSPACE PREFERENCES' : pageCopy[pageIdForTitle(title) ?? 'repositories'].eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">
        <button className="button button-secondary" onClick={onRefresh} type="button"><Icon name="refresh" size={15} /> Refresh</button>
      </div>
    </div>
  )
}

function pageIdForTitle(title: string): Exclude<PageId, 'overview'> | undefined {
  const match = (Object.keys(pageCopy) as Exclude<PageId, 'overview'>[]).find((key) => headingFor(key) === title)
  return match
}

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel content-panel ${className}`}>{children}</section>
}

function PanelTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function RepositoriesPage({
  repositories,
  url,
  setUrl,
  error,
  onAdd,
  onNavigate,
}: {
  repositories: Repository[]
  url: string
  setUrl: (value: string) => void
  error: string
  onAdd: (event: FormEvent<HTMLFormElement>) => void
  onNavigate: (page: PageId) => void
}) {
  return (
    <>
      <Panel className="connect-panel">
        <div className="connect-copy">
          <span className="connect-icon"><Icon name="git-branch" size={20} /></span>
          <div><h2>Connect a repository</h2><p>Paste a public GitHub URL to add a demo card to this browser session.</p></div>
        </div>
        <form className="repo-connect-form" onSubmit={onAdd}>
          <label className="sr-only" htmlFor="repository-url">GitHub repository URL</label>
          <div className={`input-wrap ${error ? 'input-error' : ''}`}><Icon name="external" size={16} /><input id="repository-url" onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repository" value={url} /><button className="button button-primary" type="submit"><Icon name="plus" size={16} /> Add demo repository</button></div>
          {error && <span className="form-error" role="alert">{error}</span>}
          <span className="form-help">Demo only: this validates the URL locally and does not register or scan a repository.</span>
        </form>
      </Panel>
      <div className="section-title-row"><div><h2>Connected repositories <span className="count-chip">{repositories.length}</span></h2><p>Analysis has not been run on these repositories.</p></div><button className="button button-secondary button-small" type="button"><Icon name="filter" size={15} /> Filter</button></div>
      <div className="repository-cards">
        {repositories.map((repository, index) => (
          <article className="panel repo-card" key={`${repository.owner}/${repository.name}`}>
            <div className="repo-card-top"><span className={`repo-avatar repo-${['violet', 'cyan', 'orange', 'blue'][index % 4]}`}>{repository.name.slice(0, 1)}</span><button aria-label={`More options for ${repository.name}`} className="icon-button" type="button"><Icon name="more" size={17} /></button></div>
            <h3>{repository.owner} <span>/</span> {repository.name}</h3>
            <p className="repo-url">{repository.url}</p>
            <div className="repo-meta"><span><Icon name="git-branch" size={14} /> {repository.branch}</span><span className="status-tag status-tag-neutral"><i /> Not analyzed</span></div>
            <div className="repo-card-bottom"><span>Added just now <span className="repo-meta-dot">·</span> Demo workspace</span><button aria-label={`Explore ${repository.name}`} className="icon-button" onClick={() => onNavigate('explorer')} type="button"><Icon name="arrow-up-right" size={16} /></button></div>
          </article>
        ))}
      </div>
    </>
  )
}

function ExplorerPage({ selectedFile, onSelectFile }: { selectedFile: string; onSelectFile: (file: string) => void }) {
  const files = ['src/auth/session.ts', 'src/auth/middleware.ts', 'src/api/routes.ts', 'src/config/env.ts', 'tests/auth.test.ts', 'package.json', 'README.md']
  return (
    <div className="explorer-layout">
      <Panel className="file-tree-panel">
        <PanelTitle title="storefront" subtitle="acme / main" action={<span className="branch-select"><Icon name="git-branch" size={14} /> main <Icon name="chevrons-up-down" size={13} /></span>} />
        <div className="file-tree">
          <div className="tree-folder"><span>⌄</span><Icon name="files" size={15} /> src</div>
          <div className="tree-folder tree-indent"><span>⌄</span><Icon name="files" size={15} /> auth</div>
          {files.slice(0, 2).map((file) => <button className={`tree-file ${selectedFile === file ? 'tree-file-active' : ''}`} key={file} onClick={() => onSelectFile(file)} type="button"><Icon name="code" size={14} /> {file.split('/').pop()}</button>)}
          <div className="tree-folder tree-indent"><span>›</span><Icon name="files" size={15} /> api</div>
          {files.slice(2, 4).map((file) => <button className={`tree-file ${selectedFile === file ? 'tree-file-active' : ''}`} key={file} onClick={() => onSelectFile(file)} type="button"><Icon name="code" size={14} /> {file.split('/').pop()}</button>)}
          <div className="tree-folder"><span>›</span><Icon name="files" size={15} /> tests</div>
          {files.slice(5).map((file) => <button className={`tree-file ${selectedFile === file ? 'tree-file-active' : ''}`} key={file} onClick={() => onSelectFile(file)} type="button"><Icon name={file.endsWith('.md') ? 'book' : 'code'} size={14} /> {file.split('/').pop()}</button>)}
        </div>
      </Panel>
      <Panel className="source-panel">
        <div className="source-toolbar"><div><span className="source-file-dot" /> {selectedFile}</div><span className="source-demo-label">Example snippet</span><button className="icon-button" aria-label="Copy code example" type="button"><Icon name="copy" size={15} /></button></div>
        <pre className="code-viewer"><code>{renderCode(selectedFile)}</code></pre>
        <div className="source-footnote"><Icon name="circle-help" size={14} /> Illustrative source preview. No repository has been cloned or inspected.</div>
      </Panel>
    </div>
  )
}

function renderCode(file: string) {
  const code = file.includes('middleware')
    ? `import type { Request, Response, NextFunction } from 'express'\n\nexport function requireSession(\n  request: Request,\n  response: Response,\n  next: NextFunction,\n) {\n  const session = request.session\n\n  if (!session?.userId) {\n    return response.status(401).json({\n      error: 'Authentication required',\n    })\n  }\n\n  next()\n}`
    : file.includes('routes')
      ? `import { Router } from 'express'\nimport { requireSession } from '../auth/middleware'\n\nconst router = Router()\n\nrouter.get('/profile', requireSession, async (request, response) => {\n  const profile = await loadProfile(request.session.userId)\n  return response.json(profile)\n})\n\nexport default router`
      : `import { createHash, randomBytes } from 'node:crypto'\n\nconst SESSION_TTL_SECONDS = 60 * 60 * 24\n\nexport function createSessionToken(userId: string) {\n  const token = randomBytes(32).toString('hex')\n  const tokenHash = createHash('sha256')\n    .update(token)\n    .digest('hex')\n\n  return {\n    token,\n    tokenHash,\n    userId,\n    expiresIn: SESSION_TTL_SECONDS,\n  }\n}`
  return code.split('\n').map((line, index) => `${String(index + 1).padStart(2, ' ')}  ${line}`).join('\n')
}

function FindingsPage({
  type,
  filter,
  onFilterChange,
}: {
  type: 'bug' | 'security'
  filter: SeverityFilter
  onFilterChange: (value: SeverityFilter) => void
}) {
  const security = type === 'security'
  const title = security ? 'Security findings' : 'Potential bugs'
  const findings = security
    ? [
        { severity: 'High', title: 'Unvalidated redirect target', file: 'src/auth/callback.ts', line: 42, detail: 'A redirect parameter may accept an untrusted destination.', fix: 'Allow-list trusted callback hosts and reject external destinations.' },
        { severity: 'Medium', title: 'Session cookie missing SameSite setting', file: 'src/config/cookies.ts', line: 18, detail: 'Cookie configuration does not specify a cross-site request policy.', fix: 'Set SameSite=Lax (or Strict where applicable) and retain Secure and HttpOnly.' },
        { severity: 'Low', title: 'Dependency version is outdated', file: 'package.json', line: 27, detail: 'A direct dependency is behind its current stable release.', fix: 'Review the changelog and update through the normal dependency review process.' },
      ]
    : [
        { severity: 'High', title: 'Nullable profile accessed before validation', file: 'src/profile/mapper.ts', line: 84, detail: 'The profile response can be empty, but the display name is read unconditionally.', fix: 'Validate the profile payload and provide an explicit empty-state path.' },
        { severity: 'Medium', title: 'Retry loop may not terminate', file: 'src/api/retry.ts', line: 31, detail: 'The retry counter is not incremented when the request times out.', fix: 'Increment the attempt counter for every retry and enforce a maximum.' },
        { severity: 'Low', title: 'Unused fallback branch', file: 'src/ui/notice.tsx', line: 56, detail: 'A fallback condition appears unreachable for the current input type.', fix: 'Confirm the accepted values and remove or correct the unreachable condition.' },
      ]
  const visibleFindings = findings.filter(
    (finding) => filter === 'All severities' || finding.severity === filter,
  )
  return (
    <>
      <div className="finding-summary-grid">
        <SummaryTile label={security ? 'Potential findings' : 'Potential bugs'} value={security ? '7' : '24'} note="Illustrative count" tone={security ? 'purple' : 'amber'} />
        <SummaryTile label="High severity" value={security ? '2' : '3'} note="Requires careful review" tone="red" />
        <SummaryTile label="Last scan" value="Not run" note="No real analysis available" tone="blue" />
      </div>
      <Panel className="findings-panel">
        <PanelTitle
          title={title}
          subtitle="Example findings for interface preview only"
          action={
            <label className="finding-filter-label">
              <Icon name="filter" size={15} />
              <span className="sr-only">Filter findings by severity</span>
              <select
                aria-label="Filter findings by severity"
                className="select-button"
                onChange={(event) => {
                  const value = event.target.value
                  if (isSeverityFilter(value)) onFilterChange(value)
                }}
                value={filter}
              >
                <option>All severities</option>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </label>
          }
        />
        <div className="finding-list">
          {visibleFindings.length === 0 && (
            <div className="empty-filter">No demo findings match this severity.</div>
          )}
          {visibleFindings.map((finding) => (
            <article className="finding-row" key={finding.title}>
              <span className={`severity-badge severity-${finding.severity.toLowerCase()}`}><i /> {finding.severity}</span>
              <div className="finding-main"><h3>{finding.title}</h3><p>{finding.detail}</p><div className="finding-location"><Icon name="code" size={14} /> {finding.file} <span>:</span> {finding.line}</div><div className="finding-solution"><span>Suggested solution</span><p>{finding.fix}</p></div></div>
              <button className="button button-secondary button-small" type="button"><Icon name="arrow-up-right" size={14} /> Review</button>
            </article>
          ))}
        </div>
      </Panel>
    </>
  )
}

function SummaryTile({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  return <div className="panel summary-tile"><span className={`summary-mark summary-${tone}`} /><span className="summary-label">{label}</span><strong>{value}</strong><small>{note}</small></div>
}

function FixesPage({
  status,
  onDecision,
}: {
  status: ProposalStatus
  onDecision: (status: ProposalStatus) => void
}) {
  return (
    <>
      <div className="fix-context"><span className="status-tag status-tag-neutral"><i /> {status === 'approved' ? 'Approved in demo' : status === 'changes-requested' ? 'Changes requested in demo' : 'Demo proposal'}</span><span><Icon name="repo" size={14} /> acme / storefront</span><span><Icon name="code" size={14} /> src/auth/session.ts</span><span className="diff-stat"><b>+4</b> <i>-2</i></span></div>
      <Panel className="diff-panel">
        <PanelTitle title="Handle missing session expiry" subtitle="Example patch · generated content is illustrative" action={<span className="diff-branch-label"><Icon name="git-branch" size={14} /> demo-fix/session-expiry</span>} />
        <div className="diff-explainer"><Icon name="sparkles" size={15} /> The proposed change checks for an absent expiry value before calculating remaining session time.</div>
        <div className="diff-columns">
          <div className="diff-column"><div className="diff-column-head"><span>Before</span><span>session.ts</span></div><pre><code>{`export function isSessionValid(session) {\n  const expiresAt = session.expiresAt\n  const remaining = expiresAt - Date.now()\n\n  return remaining > 0\n}`}</code></pre></div>
          <div className="diff-column diff-after"><div className="diff-column-head"><span>Proposed</span><span>session.ts</span></div><pre><code><span className="diff-added">{'+ export function isSessionValid(session) {'}{'\n+   if (!session?.expiresAt) return false'}</span>{'\n'}<span className="diff-removed">{'-   const expiresAt = session.expiresAt'}</span>{'\n'}<span className="diff-added">{'+   const remaining = session.expiresAt - Date.now()'}</span>{'\n'}<span className="diff-removed">{'-   const remaining = expiresAt - Date.now()'}</span>{'\n'}<span className="diff-added">{'+   return remaining > 0\n+ }'}</span></code></pre></div>
        </div>
        <div className="proposal-footer"><div><span className="proposal-safe-icon"><Icon name="shield-check" size={16} /></span><span><strong>Nothing is applied automatically</strong><small>Approval records your review only in this demo.</small></span></div><div className="proposal-actions"><button className="button button-secondary" onClick={() => onDecision('changes-requested')} type="button">{status === 'changes-requested' ? <><Icon name="check" size={16} /> Changes requested</> : 'Request changes'}</button><button className={`button ${status === 'approved' ? 'button-approved' : 'button-primary'}`} disabled={status === 'approved'} onClick={() => onDecision('approved')} type="button"><Icon name={status === 'approved' ? 'check' : 'shield-check'} size={16} /> {status === 'approved' ? 'Approved in demo' : 'Approve proposal'}</button></div></div>
      </Panel>
      <div className="demo-warning"><Icon name="circle-help" size={16} /><span>In the connected product, proposals remain unapplied until explicitly reviewed. This control only changes local demo state.</span></div>
    </>
  )
}

function TestingPage({ preview, onRun }: { preview: boolean; onRun: () => void }) {
  const cases = [
    { name: 'returns false for an expired session', path: 'tests/auth/session.test.ts', status: preview ? 'Preview only' : 'Not run' },
    { name: 'rejects a missing session token', path: 'tests/auth/session.test.ts', status: preview ? 'Preview only' : 'Not run' },
    { name: 'accepts a valid session token', path: 'tests/auth/session.test.ts', status: preview ? 'Preview only' : 'Not run' },
  ]
  return (
    <>
      <Panel className="testing-overview"><div className="test-overview-copy"><span className="metric-icon metric-green"><Icon name="test" size={18} /></span><div><h2>Generated test proposals</h2><p>Review suggested tests before adding them to a repository.</p></div></div><div className="test-overview-actions"><span className="status-tag status-tag-neutral"><i /> Not executed</span><button className="button button-primary" onClick={onRun} type="button"><Icon name="play" size={15} /> Preview run</button></div></Panel>
      {preview && <div className="inline-notice" role="status"><Icon name="circle-help" size={16} /> Preview acknowledged. Tests were not executed and no repository code was run.<button aria-label="Dismiss notice" type="button"><Icon name="x" size={15} /></button></div>}
      <Panel className="test-cases-panel"><PanelTitle title="Proposed test cases" subtitle="Example names and statuses only" action={<span className="count-chip">3 cases</span>} />
        <div className="test-case-list">{cases.map((test) => <div className="test-case-row" key={test.name}><span className="test-case-check"><Icon name="check" size={14} /></span><div><strong>{test.name}</strong><small>{test.path}</small></div><span className={`test-result ${preview ? 'test-result-preview' : ''}`}>{preview && <span className="status-dot status-idle" />}{test.status}</span><button aria-label={`View ${test.name}`} className="icon-button" type="button"><Icon name="arrow-up-right" size={15} /></button></div>)}</div>
      </Panel>
      <Panel className="test-output-panel"><PanelTitle title="Execution results" subtitle="Real test execution will be available with isolated workers." /><div className="empty-output"><span className="empty-output-icon"><Icon name="activity" size={20} /></span><strong>No test run yet</strong><p>DevPilot never executes repository code in this interface preview.</p></div></Panel>
    </>
  )
}

function AgentsPage() {
  const agents = [
    { name: 'Code Analyst', role: 'Finds potential bugs and code quality issues', icon: 'bug' as const, tone: 'amber', state: 'Idle' },
    { name: 'Security Sentinel', role: 'Reviews patterns for common security risks', icon: 'shield' as const, tone: 'purple', state: 'Idle' },
    { name: 'Test Engineer', role: 'Proposes focused tests around code changes', icon: 'test' as const, tone: 'green', state: 'Idle' },
    { name: 'Docs Writer', role: 'Drafts clear, maintainable documentation', icon: 'book' as const, tone: 'blue', state: 'Idle' },
  ]
  return (
    <>
      <div className="agent-summary panel"><span className="agent-summary-icon"><Icon name="sparkles" size={20} /></span><div><strong>Agents are standing by</strong><p>Connect an implemented analysis service to start real runs.</p></div><span className="status-tag status-tag-neutral"><i /> No active runs</span></div>
      <div className="agent-grid">{agents.map((agent) => <article className="panel agent-card" key={agent.name}><div className="agent-card-top"><span className={`agent-icon agent-${agent.tone}`}><Icon name={agent.icon} size={19} /></span><span className="status-tag status-tag-neutral"><i /> {agent.state}</span></div><h3>{agent.name}</h3><p>{agent.role}</p><div className="agent-card-foot"><span><Icon name="clock" size={14} /> No recent activity</span><button aria-label={`View ${agent.name} activity`} className="icon-button" type="button"><Icon name="arrow-up-right" size={15} /></button></div></article>)}</div>
      <Panel className="agent-activity"><PanelTitle title="Activity log" subtitle="Sample event stream, not a record of actual analysis" action={<button className="text-link" type="button">View all <Icon name="arrow-right" size={14} /></button>} />
        <div className="log-list"><div className="log-row"><span className="log-indicator log-neutral" /><span className="log-time">Today, 9:41 AM</span><p><strong>Workspace initialized</strong><span> Demo environment ready for review</span></p><span className="log-badge">DEMO</span></div><div className="log-row"><span className="log-indicator log-neutral" /><span className="log-time">Today, 9:40 AM</span><p><strong>Agents loaded</strong><span> 4 example agents available</span></p><span className="log-badge">DEMO</span></div></div>
      </Panel>
    </>
  )
}

function DocumentationPage() {
  return (
    <div className="docs-layout">
      <Panel className="docs-nav"><PanelTitle title="Documentation" subtitle="Preview" /><button className="docs-nav-item docs-nav-active" type="button"><Icon name="book" size={15} /> README.md</button><button className="docs-nav-item" type="button"><Icon name="code" size={15} /> API reference</button><button className="docs-nav-item" type="button"><Icon name="files" size={15} /> Architecture</button></Panel>
      <Panel className="docs-preview"><div className="docs-toolbar"><span><Icon name="book" size={15} /> README.md</span><span className="demo-pill">DEMO PREVIEW</span><button aria-label="Open documentation externally" className="icon-button" type="button"><Icon name="external" size={15} /></button></div><article className="markdown-preview"><span className="docs-overline">ACME / STOREFRONT</span><h2>Storefront</h2><p className="docs-lead">A thoughtfully designed example application for the DevPilot workspace preview.</p><hr /><h3>Getting started</h3><p>This content is a mock documentation preview. No repository content has been fetched.</p><pre><code>npm install{'\n'}npm run dev</code></pre><h3>API reference</h3><p>Endpoint documentation will be populated from the connected repository once repository analysis is available.</p><div className="api-endpoint"><span className="http-method">GET</span><code>/api/v1/health</code><span>Health check</span></div><div className="api-endpoint"><span className="http-method http-post">POST</span><code>/api/v1/repositories</code><span>Register repository</span></div><div className="docs-disclaimer"><Icon name="circle-help" size={15} /> Example documentation only. API shapes follow the documented architecture contract.</div></article></Panel>
    </div>
  )
}

function PullRequestsPage({ states, onUpdate }: { states: Record<string, string>; onUpdate: (id: string, state: string) => void }) {
  const pullRequests = [
    { id: 'pr-42', title: 'Handle missing session expiry', repo: 'acme / storefront', branch: 'devpilot/session-expiry', severity: 'Bug fix', files: 2, additions: 14, deletions: 5 },
    { id: 'pr-39', title: 'Add input validation to profile route', repo: 'platform / api-gateway', branch: 'devpilot/profile-validation', severity: 'Security', files: 3, additions: 26, deletions: 8 },
  ]
  return (
    <>
      <div className="pr-summary"><SummaryTile label="Awaiting review" value="2" note="Illustrative proposals" tone="blue" /><SummaryTile label="Approved" value="0" note="No real changes approved" tone="green" /><SummaryTile label="Merged" value="0" note="No GitHub connection" tone="purple" /></div>
      <div className="pr-list">{pullRequests.map((pr) => <Panel className="pr-card" key={pr.id}><div className="pr-card-heading"><span className="pr-icon"><Icon name="git-pull" size={18} /></span><div><div className="pr-title-row"><h3>{pr.title}</h3><span className="status-tag status-tag-neutral"><i /> {states[pr.id] ?? 'Proposed'}</span></div><p>{pr.repo} <span>·</span> {pr.id} <span>·</span> {pr.severity}</p></div></div><div className="pr-branch"><Icon name="git-branch" size={14} /> {pr.branch} <span>into</span> main <span className="pr-files">{pr.files} files changed <b>+{pr.additions}</b> <i>-{pr.deletions}</i></span></div><div className="pr-card-bottom"><span className="pr-demo-note">Demo proposal · Not on GitHub</span><div><button className="button button-secondary button-small" onClick={() => onUpdate(pr.id, 'Changes requested')} type="button">Request changes</button><button className="button button-primary button-small" onClick={() => onUpdate(pr.id, 'Approved in demo')} type="button"><Icon name="check" size={14} /> Approve</button></div></div></Panel>)}</div>
      <div className="demo-warning"><Icon name="circle-help" size={16} /><span>Approval controls only update local display state. No pull requests are created, approved, or merged.</span></div>
    </>
  )
}

function SettingsPage() {
  const [preferences, setPreferences] = useState({ notifications: true, weeklyDigest: false, reducedMotion: false })
  const [showTokenField, setShowTokenField] = useState(false)
  const [settingsSaved, setSettingsSaved] = useState(false)
  const updatePreference = (key: keyof typeof preferences) => setPreferences((current) => ({ ...current, [key]: !current[key] }))
  return (
    <div className="settings-layout">
      <div className="settings-main">
        <Panel className="settings-panel"><PanelTitle title="Workspace profile" subtitle="Your team workspace details" /><div className="settings-form-grid"><label>Workspace name<input defaultValue="Acme Engineering" onChange={() => setSettingsSaved(false)} /></label><label>Workspace URL<input defaultValue="devpilot.ai/acme" onChange={() => setSettingsSaved(false)} /></label><label className="settings-wide">Description<textarea defaultValue="Tools and insights for building better software." onChange={() => setSettingsSaved(false)} rows={3} /></label></div><div className="settings-save-row"><span>{settingsSaved ? 'Saved for this preview only.' : 'Changes are local to this preview.'}</span><button className="button button-primary button-small" onClick={() => setSettingsSaved(true)} type="button">{settingsSaved ? 'Saved locally' : 'Save changes'}</button></div></Panel>
        <Panel className="settings-panel"><PanelTitle title="Preferences" subtitle="Customize your workspace experience" /><PreferenceRow title="Activity notifications" detail="Show notifications for workspace updates." enabled={preferences.notifications} onToggle={() => updatePreference('notifications')} /><PreferenceRow title="Weekly digest" detail="Receive a weekly email with project activity." enabled={preferences.weeklyDigest} onToggle={() => updatePreference('weeklyDigest')} /><PreferenceRow title="Reduced motion" detail="Reduce animations and transitions." enabled={preferences.reducedMotion} onToggle={() => updatePreference('reducedMotion')} /></Panel>
      </div>
      <div className="settings-aside">
        <Panel className="integration-panel"><PanelTitle title="Integrations" subtitle="Connection status" /><IntegrationRow name="GitHub" description="Repository access" icon="git-branch" status="Not connected" /><IntegrationRow name="AI provider" description="Analysis and suggestions" icon="sparkles" status="Server-side only" /><IntegrationRow name="API service" description="DevPilot backend" icon="activity" status="Health endpoint configured" /></Panel>
        <Panel className="token-panel"><div className="token-icon"><Icon name="shield" size={17} /></div><h3>Credentials stay secure</h3><p>Provider secrets must be configured on the server. They are never stored in this frontend.</p><button className="text-link" onClick={() => setShowTokenField((value) => !value)} type="button">{showTokenField ? 'Hide connection info' : 'View connection info'} <Icon name="arrow-right" size={14} /></button>{showTokenField && <div className="connection-info">Configure provider credentials with backend environment variables. No token input is available in this client.</div>}</Panel>
      </div>
    </div>
  )
}

function IntegrationRow({ name, description, icon, status, online = false }: { name: string; description: string; icon: 'git-branch' | 'sparkles' | 'activity'; status: string; online?: boolean }) {
  return <div className="integration-row"><span className="integration-icon"><Icon name={icon} size={16} /></span><span className="integration-copy"><strong>{name}</strong><small>{description}</small></span><span className={`integration-status ${online ? 'integration-online' : ''}`}><i /> {status}</span></div>
}

function PreferenceRow({ title, detail, enabled, onToggle }: { title: string; detail: string; enabled: boolean; onToggle: () => void }) {
  return <div className="preference-row"><div><strong>{title}</strong><small>{detail}</small></div><button aria-checked={enabled} aria-label={`${title}: ${enabled ? 'on' : 'off'}`} className={`toggle ${enabled ? 'toggle-on' : ''}`} onClick={onToggle} role="switch" type="button"><span /></button></div>
}

export default WorkspacePage
